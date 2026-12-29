import { useEffect, useRef, useState } from 'react'
import Notice from '../../components/Notice.jsx'
import Spinner from '../../components/Spinner.jsx'
import { ApiError } from '../../lib/api.js'
import {
  copyTextToClipboard,
  downloadBlob,
  shareOrDownload,
} from '../../lib/share.js'
import {
  base64ToBlob,
  buildAiPosterBody,
  buildLocalPosterPrompt,
  requestAiPoster,
  requestAiStatus,
  requestBetaVideo,
} from './aiStudioApi.js'
import {
  buildCanvaPosterSpec,
  buildCanvaVideoSpec,
  disconnectCanva,
  requestCanvaPosterImport,
  requestCanvaStatus,
  requestCanvaVideoImport,
  startCanvaConnect,
} from './canvaApi.js'
import PosterEditor from './PosterEditor.jsx'
import { imageAdFilename, videoAdFilename } from './media.js'
import {
  MEDIA_KINDS,
  deleteStoredMedia,
  getStoredMedia,
  putStoredMedia,
} from './mediaStore.js'
import {
  CAPTION_LIMIT,
  HANDLE_LIMIT,
  buildCompletePostText,
  buildWhatsAppShareUrl,
  buildXShareUrl,
  getFinalPost,
  getSocialHandles,
  removeFinalPost,
  saveFinalPost,
  saveSocialHandles,
} from './postStore.js'

const PRIMARY_BUTTON =
  'ui-primary inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-50'

const SECONDARY_BUTTON =
  'ui-secondary inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-2.5 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-50'

const INPUT_CLASS =
  'ui-input w-full rounded-xl border border-ink/15 bg-white px-3.5 py-3 text-base leading-relaxed text-ink shadow-sm transition-colors placeholder:text-ink-soft/60 focus:border-cobalt focus:ring-2 focus:ring-cobalt/15 focus:outline-none disabled:bg-paper-deep/60 disabled:text-ink-soft/80'

const HANDLE_FIELDS = [
  {
    key: 'instagram',
    label: 'Instagram handle',
    placeholder: '@yourbrand',
  },
  {
    key: 'whatsapp',
    label: 'WhatsApp number',
    placeholder: '+91 98765 43210',
    inputMode: 'tel',
  },
  {
    key: 'x',
    label: 'X handle',
    placeholder: '@yourbrand',
  },
  {
    key: 'facebook',
    label: 'Facebook page',
    placeholder: '@yourbrand',
  },
]

const SOCIAL_SITES = {
  instagram: 'https://www.instagram.com/',
  facebook: 'https://www.facebook.com/',
}

const PLATFORM_LABELS = {
  instagram: 'Instagram',
  facebook: 'Facebook',
}

function defaultPostCaption(ad) {
  const content = ad?.content ?? {}
  const candidates = [
    content.instagramCaption,
    content.whatsappMessage,
    content.videoScript,
  ]
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

function makeTempUrl(blob) {
  if (!blob || typeof URL?.createObjectURL !== 'function') return ''
  try {
    return URL.createObjectURL(blob)
  } catch {
    return ''
  }
}

function revokeTempUrl(url) {
  if (!url) return
  try {
    if (typeof URL?.revokeObjectURL === 'function') URL.revokeObjectURL(url)
  } catch {
    // The temporary URL is already gone.
  }
}

function safeExternalUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return ''
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return ''
    return parsed.toString()
  } catch {
    return ''
  }
}

function openExternalUrl(url) {
  const safeUrl = safeExternalUrl(url)
  if (!safeUrl) return false
  try {
    if (typeof window === 'undefined' || typeof window.open !== 'function') {
      return false
    }
    window.open(safeUrl, '_blank', 'noopener,noreferrer')
    return true
  } catch {
    return false
  }
}

function normalizeCanvaStatus(data) {
  return {
    loading: false,
    configured: Boolean(data?.configured),
    connected: Boolean(data?.connected),
    expired: Boolean(data?.expired),
    videoTemplateConfigured: Boolean(data?.video_template_configured),
    message:
      typeof data?.message === 'string' && data.message.trim()
        ? data.message.trim()
        : '',
  }
}

function currentCanvaReturnTo() {
  if (typeof window === 'undefined' || !window.location) return '/projects'
  const params = new URLSearchParams(window.location.search || '')
  params.delete('canva')
  params.delete('canva_message')
  const query = params.toString()
  return `${window.location.pathname || '/projects'}${query ? `?${query}` : ''}`
}

async function blobToPngBlob(blob) {
  if (!blob) return null
  if (blob.type === 'image/png') return blob
  if (typeof Image !== 'function' || typeof document === 'undefined') return null
  const url = makeTempUrl(blob)
  if (!url) return null
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = reject
      el.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth || 1024
    canvas.height = img.naturalHeight || 1024
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(img, 0, 0)
    return await new Promise((resolve) =>
      canvas.toBlob((res) => resolve(res), 'image/png'),
    )
  } catch {
    return null
  } finally {
    revokeTempUrl(url)
  }
}

async function copyImageBlobToClipboard(blob) {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard?.write ||
    typeof ClipboardItem !== 'function'
  ) {
    return { ok: false, reason: 'unsupported' }
  }
  const pngBlob = await blobToPngBlob(blob)
  if (!pngBlob) return { ok: false, reason: 'convert' }
  try {
    await navigator.clipboard.write([
      new ClipboardItem({ 'image/png': pngBlob }),
    ])
    return { ok: true }
  } catch {
    return { ok: false, reason: 'denied' }
  }
}

function readCanvaCallbackNotice() {
  if (typeof window === 'undefined') return null
  const params = new URLSearchParams(window.location.search || '')
  const result = params.get('canva')
  if (result === 'connected') {
    return {
      tone: 'info',
      message: 'Canva connected. Use Open in Canva on a poster or video.',
    }
  }
  if (result === 'error') {
    return {
      tone: 'warning',
      message:
        params.get('canva_message') ||
        'Canva connection did not finish. Download for Canva still works.',
    }
  }
  return null
}

function SocialPlatformIcon({ platform, className = 'h-4 w-4' }) {
  if (platform === 'instagram') {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
        <rect x="3" y="3" width="18" height="18" rx="5" stroke="#E1306C" strokeWidth="2" />
        <circle cx="12" cy="12" r="4" stroke="#E1306C" strokeWidth="2" />
        <circle cx="17.5" cy="6.5" r="1.2" fill="#E1306C" />
      </svg>
    )
  }
  if (platform === 'whatsapp') {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
        <path
          d="M12 3a9 9 0 0 0-7.7 13.6L3 21l4.6-1.2A9 9 0 1 0 12 3Z"
          stroke="#25D366"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M9.4 8.7c-.2-.4-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.2.3-.9.9-.9 2.1s.9 2.4 1 2.6c.1.2 1.7 2.7 4.2 3.7 2.1.8 2.5.7 2.9.6.5 0 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1-.1-.1-.3-.2-.6-.3s-1.5-.7-1.7-.8-.4-.1-.6.1-.6.8-.8.9c-.1.2-.3.2-.6.1-.3-.1-1.2-.4-2.2-1.4-.8-.7-1.4-1.6-1.5-1.9-.2-.3 0-.4.1-.6l.4-.5c.1-.2.2-.3.3-.5 0-.2 0-.4-.1-.5l-.7-1.8Z"
          fill="#25D366"
        />
      </svg>
    )
  }
  if (platform === 'x') {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
        <path
          d="M4 4l6.8 8.9L4.4 20h2l5.4-5.9L16.3 20H20l-7.1-9.3L19 4h-2l-5 5.4L7.7 4H4Z"
          fill="currentColor"
        />
      </svg>
    )
  }
  if (platform === 'facebook') {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
        <circle cx="12" cy="12" r="9.5" fill="#1877F2" />
        <path
          d="M13.5 21.3v-7.5h2.5l.4-2.9h-2.9V9c0-.8.2-1.4 1.4-1.4h1.6V5c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1v1.9H7.5v2.9h2.6v7.5h3.4Z"
          fill="#ffffff"
        />
      </svg>
    )
  }
  return null
}

function scrollToCompletePost() {
  if (typeof document === 'undefined') return
  const node = document.getElementById('complete-post')
  if (!node || typeof node.scrollIntoView !== 'function') return
  let reduceMotion = false
  try {
    reduceMotion = Boolean(
      typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    )
  } catch {
    reduceMotion = false
  }
  node.scrollIntoView({
    behavior: reduceMotion ? 'auto' : 'smooth',
    block: 'start',
  })
}

function createIdempotencyKey() {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return `poster-${crypto.randomUUID()}`
    }
  } catch {
    // Fall back to a timestamp key below.
  }
  return `poster-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function isLoopbackUrl(value) {
  try {
    const parsed = new URL(value)
    const host = (parsed.hostname || '').toLowerCase()
    return (
      host === 'localhost' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.startsWith('127.')
    )
  } catch {
    return false
  }
}

function currentHostIsLoopback() {
  if (typeof window === 'undefined' || !window.location) return true
  const host = (window.location.hostname || '').toLowerCase()
  return (
    host === 'localhost' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.startsWith('127.')
  )
}

function buildPromptToolUrl(tool, prompt) {
  const safePrompt = String(prompt || '').trim().slice(0, 4200)
  const encoded = encodeURIComponent(safePrompt)
  if (tool === 'chatgpt') return `https://chatgpt.com/?q=${encoded}`
  if (tool === 'claude') return `https://claude.ai/new?q=${encoded}`
  if (tool === 'perplexity') return `https://www.perplexity.ai/search?q=${encoded}`
  return 'https://gemini.google.com/app'
}

function modelShortName(route) {
  if (!route) return 'AI Poster Engine'
  return 'AI Poster Engine'
}

function AdMediaStudio({
  projectId,
  ad,
  profile,
  voiceoverBlob,
  disabled = false,
  onPosterUrlChange,
}) {
  const [aiStatus, setAiStatus] = useState(null)
  const [statusLoading, setStatusLoading] = useState(true)
  const [statusError, setStatusError] = useState('')

  const [poster, setPoster] = useState({
    blob: null,
    url: '',
    restored: false,
  })
  const [posterMeta, setPosterMeta] = useState({
    prompt: '',
    route: '',
    callId: '',
    costMicro: 0,
    mediaPath: '',
    storage: '',
    message: '',
  })
  const [posterBusy, setPosterBusy] = useState(false)
  const [posterActionBusy, setPosterActionBusy] = useState('')
  const [posterNotice, setPosterNotice] = useState(null)
  const [posterFailure, setPosterFailure] = useState(null)
  const [posterEditorOpen, setPosterEditorOpen] = useState(false)
  const [hasPosterEdits, setHasPosterEdits] = useState(false)
  const [rawPosterBlob, setRawPosterBlob] = useState(null)
  const [promptNotice, setPromptNotice] = useState(null)
  const [restoringMedia, setRestoringMedia] = useState(Boolean(projectId))
  const [storageNotice, setStorageNotice] = useState('')

  const [includeVoiceover, setIncludeVoiceover] = useState(true)
  const [video, setVideo] = useState({
    status: 'idle',
    url: '',
    blob: null,
    error: '',
    restored: false,
    includedVoiceover: false,
  })
  const [videoBusy, setVideoBusy] = useState(false)
  const [videoActionBusy, setVideoActionBusy] = useState('')
  const [videoNotice, setVideoNotice] = useState(null)

  const [canvaStatus, setCanvaStatus] = useState({
    loading: true,
    configured: false,
    connected: false,
    expired: false,
    videoTemplateConfigured: false,
    message: '',
  })
  const [canvaActionBusy, setCanvaActionBusy] = useState('')
  const [canvaNotice, setCanvaNotice] = useState(readCanvaCallbackNotice)

  const [socialHandles, setSocialHandles] = useState(() =>
    getSocialHandles(projectId),
  )
  const [postCaption, setPostCaption] = useState(() => defaultPostCaption(ad))
  const [finalizedPost, setFinalizedPost] = useState(null)
  const [postNotice, setPostNotice] = useState(null)
  const [postBusy, setPostBusy] = useState(false)

  const mountedRef = useRef(true)
  const posterUrlRef = useRef('')
  const videoUrlRef = useRef('')
  const posterAbortRef = useRef(null)
  const videoAbortRef = useRef(null)
  const postCaptionRef = useRef(defaultPostCaption(ad))
  const finalizedPostRef = useRef(null)
  const previousVoiceoverRef = useRef(voiceoverBlob)

  const imageFilename = imageAdFilename(ad, 'poster')
  const videoFilename = videoAdFilename(ad)
  const canvaReady = Boolean(
    !canvaStatus.loading &&
      canvaStatus.configured &&
      canvaStatus.connected &&
      !canvaStatus.expired,
  )
  const posterCanvaLabel = canvaReady ? 'Open in Canva' : 'Download for Canva'
  const videoCanvaLabel = canvaReady
    ? 'Open video in Canva'
    : 'Download video for Canva'
  const posterCanvaHelp = canvaReady
    ? 'Opens your AI poster in Canva as an image layer and copies your caption. Editable text uses Canva tools. If Canva cannot finish, the PNG is downloaded as a fallback.'
    : canvaStatus.configured
      ? 'Downloads the PNG and copies your caption. Connect Canva with the official sign-in button to open your design directly.'
      : 'Downloads the PNG and copies your caption. Direct Canva import needs Canva Connect credentials on the server; you can still upload the downloaded PNG in Canva.'
  const videoCanvaHelp = canvaReady
    ? canvaStatus.videoTemplateConfigured
      ? 'Uploads the beta MP4 to Canva and opens your configured Brand Template with editable text fields. Copies your caption. If Canva cannot finish, the MP4 is downloaded as a fallback.'
      : 'Uploads the beta MP4 to Canva and copies your caption. Editable video text needs a configured Canva Brand Template; otherwise the MP4 is used as the media layer.'
    : canvaStatus.configured
      ? 'Downloads the MP4 and copies your caption. Connect Canva to upload the beta video directly.'
      : 'Downloads the MP4 and copies your caption. Direct Canva video import needs Canva Connect credentials on the server.'

  const completePostText = buildCompletePostText({
    caption: postCaption,
    handles: socialHandles,
  })

  const routeOptions = [aiStatus?.imageModel, aiStatus?.imageRetryModel, aiStatus?.imageRetryAltModel]
    .filter(Boolean)
    .filter((value, index, list) => list.indexOf(value) === index)
  const nextRetryRoute = (() => {
    if (!posterFailure) return ''
    const attempted = posterFailure.route || ''
    const index = routeOptions.indexOf(attempted)
    if (index >= 0) return routeOptions[index + 1] || ''
    return routeOptions.find((route) => route !== attempted) || ''
  })()
  const aiUnavailable = Boolean(
    aiStatus && !aiStatus.imageConfigured && !aiStatus.tregConfigured,
  )
  const voiceoverAvailable = Boolean(voiceoverBlob)
  const posterProgressLabel = posterBusy ? 'Designing poster...' : ''

  function releasePosterUrl() {
    if (posterUrlRef.current) {
      revokeTempUrl(posterUrlRef.current)
      posterUrlRef.current = ''
    }
  }

  function releaseVideoUrl() {
    if (videoUrlRef.current) {
      revokeTempUrl(videoUrlRef.current)
      videoUrlRef.current = ''
    }
  }

  function clearFinalizedPostState() {
    finalizedPostRef.current = null
    setFinalizedPost(null)
    setPostNotice(null)
    if (projectId && ad?.id) {
      deleteStoredMedia(projectId, ad.id, MEDIA_KINDS.finalImage)
      removeFinalPost(projectId, ad.id)
    }
  }

  function resetFinalizedPost({ resetCaption = false } = {}) {
    clearFinalizedPostState()
    if (resetCaption) {
      const nextCaption = defaultPostCaption(ad)
      postCaptionRef.current = nextCaption
      setPostCaption(nextCaption)
    }
  }

  function invalidateVideo() {
    videoAbortRef.current?.abort()
    videoAbortRef.current = null
    releaseVideoUrl()
    setVideoBusy(false)
    setVideoActionBusy('')
    setVideoNotice(null)
    setVideo({
      status: 'idle',
      url: '',
      blob: null,
      error: '',
      restored: false,
      includedVoiceover: false,
    })
    if (projectId && ad?.id) {
      deleteStoredMedia(projectId, ad.id, MEDIA_KINDS.video)
    }
    if (finalizedPostRef.current?.format === 'video') {
      clearFinalizedPostState()
    }
  }

  function currentCompletePostText() {
    return buildCompletePostText({
      caption: postCaptionRef.current,
      handles: socialHandles,
    })
  }

  useEffect(() => {
    onPosterUrlChange?.(poster.url || '')
  }, [poster.url, onPosterUrlChange])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      posterAbortRef.current?.abort()
      videoAbortRef.current?.abort()
      releasePosterUrl()
      releaseVideoUrl()
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadStatus() {
      setStatusLoading(true)
      try {
        const status = await requestAiStatus()
        if (cancelled || !mountedRef.current) return
        setAiStatus(status)
        setStatusError('')
      } catch {
        if (cancelled || !mountedRef.current) return
        setAiStatus(null)
        setStatusError(
          'AI poster settings could not be checked. You can still try one request.',
        )
      } finally {
        if (!cancelled && mountedRef.current) setStatusLoading(false)
      }
    }
    loadStatus()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadCanvaStatus() {
      try {
        const status = await requestCanvaStatus()
        if (cancelled || !mountedRef.current) return
        setCanvaStatus(normalizeCanvaStatus(status))
      } catch {
        if (cancelled || !mountedRef.current) return
        setCanvaStatus({
          loading: false,
          configured: false,
          connected: false,
          expired: false,
          videoTemplateConfigured: false,
          message:
            'Canva status is unavailable right now. Download for Canva still works.',
        })
      }
    }
    loadCanvaStatus()
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search || '')
      const result = params.get('canva')
      if (result) {
        params.delete('canva')
        params.delete('canva_message')
        const query = params.toString()
        try {
          window.history.replaceState(
            {},
            '',
            `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash || ''}`,
          )
        } catch {
          // Keep the current URL when the browser blocks history updates.
        }
      }
    }
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function restoreMedia() {
      if (!projectId || !ad?.id) {
        if (!cancelled && mountedRef.current) setRestoringMedia(false)
        return
      }
      setRestoringMedia(true)
      try {
        const [posterEntry, videoEntry] = await Promise.all([
          getStoredMedia(projectId, ad.id, MEDIA_KINDS.aiPoster),
          getStoredMedia(projectId, ad.id, MEDIA_KINDS.video),
        ])
        if (cancelled || !mountedRef.current) return

        if (posterEntry?.blob) {
          const url = makeTempUrl(posterEntry.blob)
          if (url) {
            releasePosterUrl()
            posterUrlRef.current = url
            setRawPosterBlob((current) => current || posterEntry.blob)
            setPoster({ blob: posterEntry.blob, url, restored: true })
            setPosterMeta({
              prompt:
                typeof posterEntry.meta?.prompt === 'string'
                  ? posterEntry.meta.prompt
                  : '',
              route:
                typeof posterEntry.meta?.route === 'string'
                  ? posterEntry.meta.route
                  : '',
              callId:
                typeof posterEntry.meta?.callId === 'string'
                  ? posterEntry.meta.callId
                  : '',
              costMicro: Number(posterEntry.meta?.costMicro) || 0,
              mediaPath:
                typeof posterEntry.meta?.mediaPath === 'string'
                  ? posterEntry.meta.mediaPath
                  : '',
              storage:
                typeof posterEntry.meta?.storage === 'string'
                  ? posterEntry.meta.storage
                  : '',
              message:
                typeof posterEntry.meta?.message === 'string'
                  ? posterEntry.meta.message
                  : '',
            })
          }
        }

        if (videoEntry?.blob) {
          const url = makeTempUrl(videoEntry.blob)
          if (url) {
            releaseVideoUrl()
            videoUrlRef.current = url
            setVideo({
              status: 'ready',
              url,
              blob: videoEntry.blob,
              error: '',
              restored: true,
              includedVoiceover: Boolean(videoEntry.meta?.includedVoiceover),
            })
          }
        }

        const savedFinal = getFinalPost(projectId, ad.id)
        if (savedFinal && savedFinal.format) {
          finalizedPostRef.current = savedFinal
          setFinalizedPost(savedFinal)
          if (typeof savedFinal.caption === 'string') {
            postCaptionRef.current = savedFinal.caption
            setPostCaption(savedFinal.caption)
          }
        }
      } finally {
        if (!cancelled && mountedRef.current) setRestoringMedia(false)
      }
    }
    restoreMedia()
    return () => {
      cancelled = true
    }
  }, [projectId, ad?.id])

  useEffect(() => {
    if (previousVoiceoverRef.current === voiceoverBlob) return
    previousVoiceoverRef.current = voiceoverBlob
    if (!voiceoverBlob) setIncludeVoiceover(true)
  }, [voiceoverBlob])

  async function handleCanvaConnect() {
    if (canvaActionBusy) return
    setCanvaActionBusy('connect')
    setCanvaNotice(null)
    try {
      const result = await startCanvaConnect({
        returnTo: currentCanvaReturnTo(),
      })
      const targetUrl =
        safeExternalUrl(result?.start_url) ||
        safeExternalUrl(result?.authorize_url)
      if (!targetUrl) {
        setCanvaNotice({
          tone: 'error',
          message: 'Canva did not return a sign-in link. Try again.',
        })
        return
      }
      if (!currentHostIsLoopback() && isLoopbackUrl(targetUrl)) {
        setCanvaNotice({
          tone: 'warning',
          message:
            'Canva direct sign-in is not configured for this live URL yet. Download for Canva still works.',
        })
        return
      }
      if (typeof window !== 'undefined' && window.location) {
        try {
          const targetOrigin = new URL(targetUrl).origin
          if (targetOrigin && targetOrigin !== window.location.origin) {
            setCanvaNotice({
              tone: 'warning',
              message: `Canva is configured for ${targetOrigin}, while you are on ${window.location.origin}. Open AutoAd at ${targetOrigin} first so your saved project and Canva stay together.`,
            })
            return
          }
        } catch {
          // Proceed when URL parsing is unavailable.
        }
        window.location.assign(targetUrl)
      }
    } catch (caught) {
      if (!mountedRef.current) return
      setCanvaNotice({
        tone: 'error',
        message:
          caught instanceof ApiError
            ? caught.message
            : 'Could not start the Canva connection. Download for Canva still works.',
      })
    } finally {
      if (mountedRef.current) setCanvaActionBusy('')
    }
  }

  async function handleRefreshCanvaStatus() {
    if (canvaActionBusy) return
    setCanvaActionBusy('refresh')
    setCanvaNotice(null)
    try {
      const status = await requestCanvaStatus()
      if (!mountedRef.current) return
      const next = normalizeCanvaStatus(status)
      setCanvaStatus(next)
      const connected =
        next.configured && next.connected && !next.expired
      setCanvaNotice({
        tone: connected ? 'info' : 'warning',
        message: connected
          ? 'Canva status refreshed. Use Open in Canva on a poster or video.'
          : next.message ||
            'Canva is not connected in this browser. Use Connect Canva to sign in again.',
      })
    } catch (caught) {
      if (!mountedRef.current) return
      setCanvaNotice({
        tone: 'error',
        message:
          caught instanceof ApiError
            ? caught.message
            : 'Could not check Canva status right now. Try again.',
      })
    } finally {
      if (mountedRef.current) setCanvaActionBusy('')
    }
  }

  async function handleCanvaDisconnect() {
    if (canvaActionBusy) return
    setCanvaActionBusy('disconnect')
    setCanvaNotice(null)
    try {
      await disconnectCanva()
      if (!mountedRef.current) return
      setCanvaStatus((current) => ({
        ...current,
        connected: false,
        expired: false,
        message:
          'Canva is disconnected. Download for Canva still downloads the file and copies your caption.',
      }))
      setCanvaNotice({
        tone: 'info',
        message: 'Canva disconnected. Download for Canva still works.',
      })
    } catch (caught) {
      if (!mountedRef.current) return
      setCanvaNotice({
        tone: 'error',
        message:
          caught instanceof ApiError
            ? caught.message
            : 'Could not disconnect Canva right now. Try again.',
      })
    } finally {
      if (mountedRef.current) setCanvaActionBusy('')
    }
  }

  async function handleGeneratePoster() {
    if (disabled || posterBusy || posterActionBusy || aiUnavailable) return
    const route = posterFailure && nextRetryRoute ? nextRetryRoute : ''
    setPosterBusy(true)
    setPosterNotice(null)
    setPosterFailure(null)
    setStorageNotice('')
    setPromptNotice(null)
    const controller = new AbortController()
    posterAbortRef.current = controller

    try {
      const result = await requestAiPoster(
        buildAiPosterBody({
          ad: { ...ad, projectId },
          profile,
          route,
          idempotencyKey: createIdempotencyKey(),
        }),
        { signal: controller.signal },
      )
      if (!mountedRef.current || controller.signal.aborted) return
      if (!result?.ok || !result?.image_base64) {
        throw new ApiError(
          result?.message || 'Poster generation did not return an image. Please try again.',
          502,
        )
      }
      const blob = base64ToBlob(result.image_base64, result.mime_type)
      const url = makeTempUrl(blob)
      if (!url) {
        throw new ApiError('Poster preview is not supported in this browser.', 502)
      }

      releasePosterUrl()
      posterUrlRef.current = url
      setRawPosterBlob(blob)
      setHasPosterEdits(false)
      setPosterEditorOpen(false)
      setPoster({ blob, url, restored: false })
      setPosterMeta({
        prompt: typeof result.prompt === 'string' ? result.prompt : '',
        route: typeof result.route === 'string' ? result.route : '',
        callId: typeof result.call_id === 'string' ? result.call_id : '',
        costMicro: Number(result.cost_micro) || 0,
        mediaPath: typeof result.media_path === 'string' ? result.media_path : '',
        storage: typeof result.storage === 'string' ? result.storage : '',
        message: typeof result.message === 'string' ? result.message : '',
      })

      invalidateVideo()
      resetFinalizedPost({ resetCaption: false })

      let saved = true
      if (projectId && ad?.id) {
        saved = await putStoredMedia(projectId, ad.id, MEDIA_KINDS.aiPoster, blob, {
          name: imageFilename,
          prompt: result.prompt || '',
          route: result.route || '',
          callId: result.call_id || '',
          costMicro: Number(result.cost_micro) || 0,
          mediaPath: result.media_path || '',
          storage: result.storage || '',
          message: result.message || '',
        })
      }
      if (!mountedRef.current) return
      setPosterNotice({
        tone: 'info',
        message: [
          result.message || 'AI poster generated.',
          'Review spelling and offer details in your ad language before posting.',
          saved
            ? ''
            : 'This browser could not save the poster for later. Download it if you want to keep it.',
        ]
          .filter(Boolean)
          .join(' '),
      })
    } catch (caught) {
      if (!mountedRef.current || caught?.name === 'AbortError') return
      const message =
        caught instanceof ApiError
          ? caught.message
          : 'Could not generate an AI poster right now. Please try again.'
      const attemptedRoute = route || aiStatus?.imageModel || ''
      setPosterFailure({ message, route: attemptedRoute })
    } finally {
      if (posterAbortRef.current === controller) posterAbortRef.current = null
      if (mountedRef.current) setPosterBusy(false)
    }
  }

  function currentPosterPrompt() {
    return (
      posterMeta.prompt ||
      posterFailure?.prompt ||
      buildLocalPosterPrompt({ ad: { ...ad, projectId }, profile })
    )
  }

  async function handleCopyPrompt() {
    const prompt = currentPosterPrompt()
    const copied = await copyTextToClipboard(prompt)
    if (!mountedRef.current) return
    setPromptNotice({
      tone: copied ? 'info' : 'error',
      message: copied
        ? 'Poster prompt copied. Paste it into your preferred AI tool to create an image.'
        : 'Could not copy the prompt in this browser. Open the prompt in the panel and copy it manually.',
    })
  }

  async function handleOpenPromptTool(tool, label) {
    const prompt = currentPosterPrompt()
    const url = buildPromptToolUrl(tool, prompt)
    const copied = await copyTextToClipboard(prompt)
    const opened = openExternalUrl(url)
    if (!mountedRef.current) return
    if (!opened) {
      setPromptNotice({
        tone: 'error',
        message: `Could not open ${label}. Allow pop-ups for AutoAd and try again.${copied ? ' Your prompt was copied.' : ''}`,
      })
      return
    }
    if (tool === 'gemini') {
      setPromptNotice({
        tone: 'info',
        message: copied
          ? 'Gemini opened and your poster prompt is copied — press Ctrl+V (or Cmd+V) in the box.'
          : 'Gemini opened. Use Copy poster prompt and paste it into the box.',
      })
      return
    }
    setPromptNotice({
      tone: 'info',
      message: `${label} opened with your poster prompt loaded in the message box.${copied ? ' It is also copied to your clipboard.' : ''}`,
    })
  }

  async function handleApplyPosterEdit(editedBlob) {
    if (!editedBlob) return
    const url = makeTempUrl(editedBlob)
    if (!url) return
    if (!rawPosterBlob && poster.blob) {
      setRawPosterBlob(poster.blob)
    }
    releasePosterUrl()
    posterUrlRef.current = url
    setPoster({ blob: editedBlob, url, restored: false })
    setHasPosterEdits(true)
    setPosterEditorOpen(false)
    invalidateVideo()
    resetFinalizedPost({ resetCaption: false })
    if (projectId && ad?.id) {
      await putStoredMedia(projectId, ad.id, MEDIA_KINDS.aiPoster, editedBlob, {
        name: imageFilename,
        prompt: posterMeta.prompt || '',
        route: posterMeta.route || '',
        callId: posterMeta.callId || '',
        costMicro: posterMeta.costMicro || 0,
        mediaPath: posterMeta.mediaPath || '',
        storage: posterMeta.storage || '',
        message: 'Poster updated with your edits.',
      })
    }
    if (!mountedRef.current) return
    setPosterNotice({
      tone: 'info',
      message: 'Poster edits applied! Ready to download, share or open in Canva.',
    })
  }

  async function handleResetPosterEdit() {
    if (!rawPosterBlob) return
    const url = makeTempUrl(rawPosterBlob)
    if (!url) return
    releasePosterUrl()
    posterUrlRef.current = url
    setPoster({ blob: rawPosterBlob, url, restored: false })
    setHasPosterEdits(false)
    setPosterEditorOpen(false)
    invalidateVideo()
    if (projectId && ad?.id) {
      await putStoredMedia(projectId, ad.id, MEDIA_KINDS.aiPoster, rawPosterBlob, {
        name: imageFilename,
        prompt: posterMeta.prompt || '',
        route: posterMeta.route || '',
        callId: posterMeta.callId || '',
        costMicro: posterMeta.costMicro || 0,
        mediaPath: posterMeta.mediaPath || '',
        storage: posterMeta.storage || '',
        message: posterMeta.message || '',
      })
    }
    if (!mountedRef.current) return
    setPosterNotice({
      tone: 'info',
      message: 'Poster reset to the original generated version.',
    })
  }

  async function handleDownloadPoster() {
    if (!poster.blob || posterBusy || posterActionBusy) return
    setPosterNotice(null)
    const ok = downloadBlob(poster.blob, imageFilename)
    setPosterNotice(
      ok
        ? { tone: 'info', message: 'AI poster downloaded as PNG.' }
        : {
            tone: 'error',
            message: 'Could not start the download in this browser.',
          },
    )
  }

  async function handleSharePoster() {
    if (disabled || !poster.blob || posterBusy || posterActionBusy) return
    setPosterActionBusy('share')
    setPosterNotice(null)
    try {
      const result = await shareOrDownload(poster.blob, {
        filename: imageFilename,
        title: ad?.occasion || 'AutoAd poster',
        text: `${profile?.businessName || 'AutoAd'} · ${ad?.occasion || ''}`.trim(),
      })
      if (result.status === 'shared') {
        setPosterNotice({ tone: 'info', message: 'Poster shared with the PNG attached.' })
      } else if (result.status === 'downloaded') {
        setPosterNotice({ tone: 'info', message: result.message })
      } else if (result.status === 'error') {
        setPosterNotice({ tone: 'error', message: result.message })
      }
    } catch {
      setPosterNotice({
        tone: 'error',
        message: 'Could not share the poster right now. Please try again.',
      })
    } finally {
      if (mountedRef.current) setPosterActionBusy('')
    }
  }

  async function handleOpenImageInCanva() {
    if (disabled || posterBusy || posterActionBusy || !poster.blob) return
    setPosterActionBusy('canva')
    setPosterNotice(null)
    try {
      if (canvaReady) {
        try {
          const result = await requestCanvaPosterImport({
            pngBlob: poster.blob,
            spec: buildCanvaPosterSpec({ ad, profile }),
          })
          if (!mountedRef.current) return
          const editUrl = safeExternalUrl(result?.edit_url)
          if (editUrl) {
            const opened = openExternalUrl(editUrl)
            const copied = await copyTextToClipboard(currentCompletePostText())
            if (!mountedRef.current) return
            setPosterNotice({
              tone: 'info',
              message: opened
                ? copied
                  ? 'Canva opened your poster and the caption was copied.'
                  : 'Canva opened your poster.'
                : copied
                  ? 'Your Canva poster is ready and the caption was copied.'
                  : 'Your Canva poster is ready.',
              url: editUrl,
            })
            return
          }
          const resultMessage =
            typeof result?.message === 'string' && result.message.trim()
              ? result.message.trim()
              : 'Canva did not return an edit link.'
          const downloaded = downloadBlob(poster.blob, imageFilename)
          const copied = await copyTextToClipboard(currentCompletePostText())
          if (!mountedRef.current) return
          if (!downloaded) {
            setPosterNotice({
              tone: 'error',
              message:
                'Could not download the image for Canva. Use Download PNG, then upload it in Canva.',
            })
            return
          }
          setPosterNotice({
            tone: 'warning',
            message: `Canva handoff: image downloaded${copied ? ' and caption copied' : ''}. ${resultMessage} Use the downloaded PNG in Canva instead.`,
          })
          return
        } catch (caught) {
          if (!mountedRef.current) return
          if (caught instanceof ApiError && caught.status === 401) {
            setCanvaStatus((current) => ({
              ...current,
              connected: false,
              expired: true,
              message:
                'Your Canva session expired. Connect Canva again to keep editing.',
            }))
          }
          const reason =
            caught instanceof ApiError
              ? caught.message
              : 'Canva direct editing was unavailable.'
          const downloaded = downloadBlob(poster.blob, imageFilename)
          const copied = await copyTextToClipboard(currentCompletePostText())
          if (!mountedRef.current) return
          if (!downloaded) {
            setPosterNotice({
              tone: 'error',
              message:
                'Could not download the image for Canva. Use Download PNG, then upload it in Canva.',
            })
            return
          }
          setPosterNotice({
            tone: 'warning',
            message: `Canva handoff: image downloaded${copied ? ' and caption copied' : ''}. ${reason} Use the downloaded PNG in Canva instead.`,
          })
          return
        }
      }

      const downloaded = downloadBlob(poster.blob, imageFilename)
      const copied = await copyTextToClipboard(currentCompletePostText())
      if (!mountedRef.current) return
      if (!downloaded) {
        setPosterNotice({
          tone: 'error',
          message:
            'Could not download the image for Canva. Use Download PNG, then upload it in Canva.',
        })
        return
      }
      const suffix = canvaStatus.configured
        ? canvaStatus.expired
          ? ' Your Canva session expired; connect Canva again to edit directly.'
          : ' Connect Canva first to open posters directly; upload the PNG in Canva to edit it.'
        : ' Direct loading into Canva needs Canva Connect API credentials, which are not configured. Upload the PNG in Canva to edit it.'
      setPosterNotice({
        tone: 'info',
        message: copied
          ? `Canva handoff: image downloaded and caption copied.${suffix}`
          : `Canva handoff: image downloaded.${suffix}`,
      })
    } catch (caught) {
      if (!mountedRef.current) return
      setPosterNotice({
        tone: 'error',
        message:
          caught instanceof Error
            ? caught.message
            : 'Could not prepare the image for Canva. Please try again.',
      })
    } finally {
      if (mountedRef.current) setPosterActionBusy('')
    }
  }

  async function handleFinalizeImage() {
    if (disabled || posterBusy || posterActionBusy || !poster.blob) return
    setPosterNotice(null)
    setPostNotice(null)
    const caption = postCaptionRef.current.trim()
      ? postCaptionRef.current
      : defaultPostCaption(ad)
    if (caption !== postCaptionRef.current) {
      postCaptionRef.current = caption
      setPostCaption(caption)
    }
    const meta = {
      format: 'image',
      templateId: 'ai-poster',
      caption,
      finalizedAt: new Date().toISOString(),
      adUpdatedAt: typeof ad?.updatedAt === 'string' ? ad.updatedAt : '',
    }
    finalizedPostRef.current = meta
    setFinalizedPost(meta)
    if (projectId && ad?.id) {
      const saved = saveFinalPost(projectId, ad.id, meta)
      if (!saved.ok) setPostNotice({ tone: 'warning', message: saved.message })
    }
    setPosterNotice({
      tone: 'info',
      message: 'Image finalized. Complete your post below.',
    })
    scrollToCompletePost()
  }

  async function handleCreateVideo() {
    if (disabled || videoBusy || videoActionBusy || !poster.blob) return
    invalidateVideo()
    setVideoBusy(true)
    setVideoNotice(null)
    const controller = new AbortController()
    videoAbortRef.current = controller
    try {
      const audioBlob =
        includeVoiceover && voiceoverBlob ? voiceoverBlob : undefined
      const blob = await requestBetaVideo({
        frameBlob: poster.blob,
        audioBlob,
        signal: controller.signal,
      })
      if (!mountedRef.current || controller.signal.aborted) return
      const url = makeTempUrl(blob)
      if (!url) {
        setVideo({
          status: 'error',
          url: '',
          blob: null,
          error: 'Video preview is not supported in this browser.',
          restored: false,
          includedVoiceover: false,
        })
        return
      }
      releaseVideoUrl()
      videoUrlRef.current = url
      setVideo({
        status: 'ready',
        url,
        blob,
        error: '',
        restored: false,
        includedVoiceover: Boolean(audioBlob),
      })
      if (projectId && ad?.id) {
        const saved = await putStoredMedia(
          projectId,
          ad.id,
          MEDIA_KINDS.video,
          blob,
          {
            adUpdatedAt:
              typeof ad?.updatedAt === 'string' ? ad.updatedAt : '',
            includedVoiceover: Boolean(audioBlob),
            name: videoFilename,
            beta: true,
          },
        )
        if (mountedRef.current && !saved) {
          setStorageNotice(
            "Your beta video is ready now, but this browser couldn't save it for later. Download it if you want to keep it.",
          )
        }
      }
    } catch (caught) {
      if (!mountedRef.current || caught?.name === 'AbortError') return
      setVideo({
        status: 'error',
        url: '',
        blob: null,
        error:
          caught instanceof ApiError
            ? caught.message
            : 'Could not create the beta video right now. Please try again.',
        restored: false,
        includedVoiceover: false,
      })
    } finally {
      if (videoAbortRef.current === controller) videoAbortRef.current = null
      if (mountedRef.current) setVideoBusy(false)
    }
  }

  async function handleDownloadVideo() {
    if (!video.blob || videoBusy || videoActionBusy) return
    setVideoNotice(null)
    const ok = downloadBlob(video.blob, videoFilename)
    if (!ok) {
      setVideoNotice({
        tone: 'error',
        message: 'Could not start the download in this browser.',
      })
      return
    }
    setVideoNotice({ tone: 'info', message: 'Beta video downloaded as MP4.' })
  }

  async function handleShareVideo() {
    if (!video.blob || videoBusy || videoActionBusy) return
    setVideoActionBusy('share')
    setVideoNotice(null)
    try {
      const result = await shareOrDownload(video.blob, {
        filename: videoFilename,
        title: ad?.occasion || 'AutoAd beta video',
        text: `${profile?.businessName || 'AutoAd'} · ${ad?.occasion || ''}`.trim(),
      })
      if (result.status === 'shared') {
        setVideoNotice({ tone: 'info', message: 'Beta video shared with the MP4 attached.' })
      } else if (result.status === 'downloaded') {
        setVideoNotice({ tone: 'info', message: result.message })
      } else if (result.status === 'error') {
        setVideoNotice({ tone: 'error', message: result.message })
      }
    } catch {
      setVideoNotice({
        tone: 'error',
        message: 'Could not share the beta video right now. Please try again.',
      })
    } finally {
      if (mountedRef.current) setVideoActionBusy('')
    }
  }

  async function handleOpenVideoInCanva() {
    if (!video.blob || videoBusy || videoActionBusy) return
    setVideoNotice(null)
    setVideoActionBusy('canva')
    try {
      if (canvaReady) {
        try {
          const result = await requestCanvaVideoImport({
            videoBlob: video.blob,
            spec: buildCanvaVideoSpec({ ad, profile }),
          })
          if (!mountedRef.current) return
          const editUrl = safeExternalUrl(result?.edit_url)
          if (editUrl) {
            const opened = openExternalUrl(editUrl)
            const copied = await copyTextToClipboard(currentCompletePostText())
            if (!mountedRef.current) return
            setVideoNotice({
              tone: 'info',
              message: opened
                ? copied
                  ? 'Canva opened your video design and the caption was copied.'
                  : 'Canva opened your video design.'
                : copied
                  ? 'Your Canva video design is ready and the caption was copied.'
                  : 'Your Canva video design is ready.',
              url: editUrl,
            })
            return
          }
          const resultMessage =
            typeof result?.message === 'string' && result.message.trim()
              ? result.message.trim()
              : 'Canva did not return an editable video design.'
          const downloaded = downloadBlob(video.blob, videoFilename)
          const copied = await copyTextToClipboard(currentCompletePostText())
          if (!mountedRef.current) return
          if (!downloaded) {
            setVideoNotice({
              tone: 'error',
              message:
                'Could not download the video for Canva. Use Download MP4, then upload it in Canva.',
            })
            return
          }
          setVideoNotice({
            tone: 'warning',
            message: `Canva handoff: video downloaded${copied ? ' and caption copied' : ''}. ${resultMessage}`,
          })
          return
        } catch (caught) {
          if (!mountedRef.current) return
          if (caught instanceof ApiError && caught.status === 401) {
            setCanvaStatus((current) => ({
              ...current,
              connected: false,
              expired: true,
              message:
                'Your Canva session expired. Connect Canva again to keep editing.',
            }))
          }
          const reason =
            caught instanceof ApiError
              ? caught.message
              : 'Canva direct editing was unavailable.'
          const downloaded = downloadBlob(video.blob, videoFilename)
          const copied = await copyTextToClipboard(currentCompletePostText())
          if (!mountedRef.current) return
          if (!downloaded) {
            setVideoNotice({
              tone: 'error',
              message:
                'Could not download the video for Canva. Use Download MP4, then upload it in Canva.',
            })
            return
          }
          setVideoNotice({
            tone: 'warning',
            message: `Canva handoff: video downloaded${copied ? ' and caption copied' : ''}. ${reason} Upload the downloaded MP4 in Canva to edit it.`,
          })
          return
        }
      }

      const downloaded = downloadBlob(video.blob, videoFilename)
      const copied = await copyTextToClipboard(currentCompletePostText())
      if (!mountedRef.current) return
      if (!downloaded) {
        setVideoNotice({
          tone: 'error',
          message:
            'Could not download the video for Canva. Use Download MP4, then upload it in Canva.',
        })
        return
      }
      const suffix = canvaStatus.configured
        ? canvaStatus.expired
          ? ' Your Canva session expired; connect Canva again to edit directly.'
          : ' Connect Canva first to open videos directly; upload the MP4 in Canva to edit it.'
        : ' Direct loading into Canva video needs Canva Connect API credentials, which are not configured. Upload the MP4 in Canva to edit it.'
      setVideoNotice({
        tone: 'info',
        message: copied
          ? `Canva handoff: video downloaded and caption copied.${suffix}`
          : `Canva handoff: video downloaded.${suffix}`,
      })
    } catch (caught) {
      if (!mountedRef.current) return
      setVideoNotice({
        tone: 'error',
        message:
          caught instanceof Error
            ? caught.message
            : 'Could not prepare the video for Canva. Please try again.',
      })
    } finally {
      if (mountedRef.current) setVideoActionBusy('')
    }
  }

  function handleFinalizeVideo() {
    if (disabled || videoBusy || videoActionBusy || !video.blob) return
    const caption = postCaptionRef.current.trim()
      ? postCaptionRef.current
      : defaultPostCaption(ad)
    if (caption !== postCaptionRef.current) {
      postCaptionRef.current = caption
      setPostCaption(caption)
    }
    const meta = {
      format: 'video',
      templateId: 'beta-video',
      caption,
      finalizedAt: new Date().toISOString(),
      adUpdatedAt: typeof ad?.updatedAt === 'string' ? ad.updatedAt : '',
    }
    finalizedPostRef.current = meta
    setFinalizedPost(meta)
    setPostNotice(null)
    setVideoNotice({
      tone: 'info',
      message: 'Video finalized. Complete your post below.',
    })
    if (projectId && ad?.id) {
      const saved = saveFinalPost(projectId, ad.id, meta)
      if (!saved.ok) setPostNotice({ tone: 'warning', message: saved.message })
    }
    scrollToCompletePost()
  }

  function handlePostCaptionChange(event) {
    const value = event.target.value.slice(0, CAPTION_LIMIT)
    postCaptionRef.current = value
    setPostCaption(value)
    if (finalizedPostRef.current && projectId && ad?.id) {
      const nextMeta = { ...finalizedPostRef.current, caption: value }
      finalizedPostRef.current = nextMeta
      setFinalizedPost(nextMeta)
      const saved = saveFinalPost(projectId, ad.id, nextMeta)
      if (!saved.ok) setPostNotice({ tone: 'warning', message: saved.message })
    }
  }

  function handleHandleChange(field, value) {
    const clean = value.slice(0, HANDLE_LIMIT)
    const next = { ...socialHandles, [field]: clean }
    setSocialHandles(next)
    if (projectId) {
      const saved = saveSocialHandles(projectId, next)
      if (!saved.ok) setPostNotice({ tone: 'warning', message: saved.message })
    }
  }

  function getFinalizedMedia() {
    const meta = finalizedPostRef.current
    if (!meta) {
      return { error: 'Finalize an image or video first.' }
    }
    if (meta.format === 'video') {
      if (!video.blob) {
        return {
          error: 'Create the beta video again, then finalize it for this post.',
        }
      }
      return {
        blob: video.blob,
        filename: videoFilename,
        kind: 'video',
        label: 'Beta video',
      }
    }
    if (!poster.blob) {
      return { error: 'Generate the AI poster again to rebuild the post media.' }
    }
    return {
      blob: poster.blob,
      filename: imageFilename,
      kind: 'image',
      label: 'AI poster',
    }
  }

  function handleDownloadPostMedia() {
    const media = getFinalizedMedia()
    if (media.error) {
      setPostNotice({ tone: 'error', message: media.error })
      return
    }
    const ok = downloadBlob(media.blob, media.filename)
    setPostNotice(
      ok
        ? { tone: 'info', message: `${media.label} downloaded.` }
        : {
            tone: 'error',
            message: 'Could not start the download in this browser.',
          },
    )
  }

  async function handleCopyPostText() {
    const text = currentCompletePostText() || defaultPostCaption(ad)
    if (!text.trim()) {
      setPostNotice({
        tone: 'error',
        message: 'Add a caption or handle first.',
      })
      return
    }
    const copied = await copyTextToClipboard(text)
    setPostNotice(
      copied
        ? { tone: 'info', message: 'Caption copied.' }
        : {
            tone: 'error',
            message: 'Could not copy the caption in this browser.',
          },
    )
  }

  async function handleCopyPostImage() {
    const media = getFinalizedMedia()
    if (media.error) {
      setPostNotice({ tone: 'error', message: media.error })
      return
    }
    if (media.kind !== 'image') {
      setPostNotice({
        tone: 'info',
        message:
          'Copy image works for posters. For beta video, use Post on socials or Download video.',
      })
      return
    }
    const result = await copyImageBlobToClipboard(media.blob)
    if (!mountedRef.current) return
    if (result.ok) {
      setPostNotice({
        tone: 'info',
        message:
          'Poster image copied! Paste it (Ctrl+V / Cmd+V) directly into WhatsApp Web, X or Facebook.',
      })
    } else if (result.reason === 'unsupported') {
      setPostNotice({
        tone: 'warning',
        message:
          'This browser does not support copying images directly. Use Post on socials or Download image.',
      })
    } else {
      setPostNotice({
        tone: 'error',
        message:
          'Could not copy the image to the clipboard. Use Download image instead.',
      })
    }
  }

  async function handleSharePost() {
    if (disabled || postBusy) return
    const media = getFinalizedMedia()
    if (media.error) {
      setPostNotice({ tone: 'error', message: media.error })
      return
    }
    const text = currentCompletePostText() || defaultPostCaption(ad)
    setPostNotice(null)
    setPostBusy(true)
    try {
      const result = await shareOrDownload(media.blob, {
        filename: media.filename,
        title: ad?.occasion || 'AutoAd post',
        text,
      })
      if (result.status === 'shared') {
        setPostNotice({
          tone: 'info',
          message: 'Post shared using your device share sheet with the media attached.',
        })
      } else if (result.status === 'downloaded') {
        const copied = await copyTextToClipboard(text)
        setPostNotice({
          tone: 'info',
          message: copied
            ? `Sharing is not available here, so the ${media.kind} was downloaded and the caption was copied. Attach the file and paste the caption in your social app.`
            : `Sharing is not available here, so the ${media.kind} was downloaded. Add the caption from above in your social app.`,
        })
      } else if (result.status === 'error') {
        setPostNotice({ tone: 'error', message: result.message })
      }
    } catch {
      setPostNotice({
        tone: 'error',
        message: 'Could not prepare this post right now. Please try again.',
      })
    } finally {
      if (mountedRef.current) setPostBusy(false)
    }
  }

  async function handleOpenPlatform(platform) {
    if (disabled || postBusy) return
    const media = getFinalizedMedia()
    if (media.error) {
      setPostNotice({ tone: 'error', message: media.error })
      return
    }
    const text = currentCompletePostText() || defaultPostCaption(ad)
    const platformLabel =
      platform === 'whatsapp'
        ? 'WhatsApp'
        : platform === 'x'
          ? 'X'
          : PLATFORM_LABELS[platform] || ''
    if (!platformLabel) return
    setPostNotice(null)

    if (platform === 'whatsapp' || platform === 'x') {
      const targetUrl =
        platform === 'whatsapp'
          ? buildWhatsAppShareUrl(socialHandles.whatsapp, text)
          : buildXShareUrl(text, socialHandles.x)
      const opened = openExternalUrl(targetUrl)
      const downloaded = downloadBlob(media.blob, media.filename)
      if (!opened) {
        setPostNotice({
          tone: 'error',
          message: `Could not open ${platformLabel} in a new tab. Allow pop-ups for AutoAd and try again.`,
        })
        return
      }
      setPostNotice({
        tone: 'info',
        message: downloaded
          ? `${platformLabel} opened in a new tab with your post text. The ${media.kind} was also downloaded so you can attach it.`
          : `${platformLabel} opened in a new tab with your post text. Attach the finalized media from the preview.`,
      })
      return
    }

    const siteUrl = SOCIAL_SITES[platform]
    const opened = openExternalUrl(siteUrl)
    const downloaded = downloadBlob(media.blob, media.filename)
    const copied = await copyTextToClipboard(text)
    if (!opened) {
      setPostNotice({
        tone: 'error',
        message: `Could not open ${platformLabel} in a new tab. Allow pop-ups for AutoAd and try again.`,
      })
      return
    }
    if (downloaded && copied) {
      setPostNotice({
        tone: 'info',
        message: `Opened ${platformLabel}. The ${media.kind} was downloaded and the caption was copied. Attach the file and paste the caption to post.`,
      })
    } else if (downloaded) {
      setPostNotice({
        tone: 'info',
        message: `Opened ${platformLabel} and downloaded the ${media.kind}. Copy the caption from above and attach the file to post.`,
      })
    } else {
      setPostNotice({
        tone: 'warning',
        message: `Opened ${platformLabel}, but the ${media.kind} could not be downloaded automatically. Use the download button in the preview.`,
      })
    }
  }

  const posterModelLabel = modelShortName(
    posterMeta.route || aiStatus?.imageModel,
  )
  const canvaStateLabel = canvaStatus.loading
    ? 'Checking Canva...'
    : canvaReady
      ? 'Canva connected'
      : canvaStatus.configured
        ? canvaStatus.expired
          ? 'Canva session expired'
          : 'Canva not connected'
        : 'Canva setup needed'

  return (
    <section
      aria-labelledby="photo-ads-heading"
      className="ui-card ui-card-accent mt-8 scroll-mt-24 rounded-2xl border border-ink/12 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-ink/10 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="ui-kicker">AI media studio</p>
          <h2
            id="photo-ads-heading"
            className="mt-2 font-editorial text-3xl leading-none tracking-[-0.025em] text-ink sm:text-4xl"
          >
            Poster, voice and beta video
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft">
            Generate your AI poster from Sarvam&apos;s creative direction. Turn
            it into a basic beta video with optional Sarvam Bulbul voiceover,
            then preview and hand off to Canva or share the real PNG or MP4.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="ui-tag">Powered by Sarvam</span>
          <span className="ui-tag ui-tag-solid">Beta video · Pre-release</span>
        </div>
      </div>

      {storageNotice ? (
        <p className="mt-3 rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-2 text-sm leading-relaxed text-amber-950">
          {storageNotice}
        </p>
      ) : null}
      {restoringMedia ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-ink-soft">
          <Spinner /> Checking for a saved AI poster and beta video...
        </p>
      ) : null}

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)]">
        <article className="ui-poster-studio rounded-2xl border border-ink/12 bg-paper-light p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold tracking-[0.08em] text-coral-deep uppercase">
                AI poster
              </p>
              <h3 className="mt-1 font-editorial text-2xl leading-none text-ink sm:text-3xl">
                A finished poster, not a local template
              </h3>
            </div>
            <span className="ui-tag ui-tag-solid">AI Poster · 1:1</span>
          </div>

          <div className="ui-canvas-frame relative mt-4 overflow-hidden rounded-2xl border">
            {poster.url ? (
              <img
                src={poster.url}
                alt={`AI generated poster for ${profile?.businessName || 'your business'}`}
                className="block aspect-square w-full object-contain"
              />
            ) : (
              <div className="flex aspect-square w-full flex-col items-center justify-center bg-[radial-gradient(circle_at_28%_20%,rgba(240,194,89,0.32),transparent_44%),radial-gradient(circle_at_80%_82%,rgba(158,207,192,0.32),transparent_46%),linear-gradient(145deg,#1f5145,#18261f)] px-6 text-center text-paper-light">
                <span
                  aria-hidden="true"
                  className="grid h-14 w-14 place-items-center rounded-2xl bg-paper-light/12 text-sun"
                >
                  <svg viewBox="0 0 24 24" fill="none" className="h-7 w-7">
                    <path
                      d="M4 18.5 8.5 14l3.2 3.2L16 12l4 6.5H4Z"
                      fill="currentColor"
                      opacity=".9"
                    />
                    <circle cx="8" cy="7.5" r="2.5" fill="currentColor" />
                  </svg>
                </span>
                <p className="mt-4 max-w-xs font-editorial text-2xl leading-tight text-paper-light">
                  Your AI poster will appear here.
                </p>
                <p className="mt-2 max-w-xs text-sm leading-relaxed text-paper-light/72">
                  Generate once to turn Sarvam&apos;s creative direction into a
                  finished poster with your headline, brand name and CTA.
                </p>
              </div>
            )}
            {posterBusy ? (
              <div className="absolute inset-0 grid place-items-center bg-ink/70 p-5 text-center text-paper-light backdrop-blur-[2px]">
                <div>
                  <Spinner className="mx-auto h-7 w-7" />
                  <p className="mt-3 text-sm font-semibold">{posterProgressLabel}</p>
                  <p className="mt-1 text-sm text-paper-light/72">
                    Designing your poster. This usually takes a few seconds.
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          {poster.blob ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
              <span className="ui-tag">{posterModelLabel}</span>
              {poster.restored ? <span className="ui-tag">Saved on this device</span> : null}
            </div>
          ) : null}

          {statusError ? (
            <p className="mt-3 rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-2 text-sm leading-relaxed text-amber-950">
              {statusError}
            </p>
          ) : null}
          {aiStatus?.message ? (
            <p className="mt-3 text-sm leading-relaxed text-ink-soft">
              {aiStatus.message}
            </p>
          ) : null}
          {aiUnavailable ? (
            <div className="mt-3">
              <Notice tone="warning">
                AI poster generation is not configured on this server yet. You
                can still copy or open your Sarvam-crafted poster prompt below.
              </Notice>
            </div>
          ) : (
            <p className="mt-3 text-sm leading-relaxed text-ink-soft">
              Creates a square poster directly from Sarvam&apos;s grounded
              headline, palette and business facts. One request runs per click.
              {statusLoading ? ' Checking server setup...' : ''}
            </p>
          )}

          {posterFailure ? (
            <div className="mt-4 rounded-2xl border border-red-200 bg-red-50/70 p-4">
              <p className="text-sm font-bold text-red-900">
                Poster generation did not finish
              </p>
              <p className="mt-1 text-sm leading-relaxed text-red-900/85">
                {posterFailure.message}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-red-900/80">
                {nextRetryRoute
                  ? 'Try again with one click, or open the preloaded prompt in ChatGPT, Claude or Perplexity below.'
                  : 'Try again, or open the preloaded prompt in ChatGPT, Claude or Perplexity below.'}
              </p>
            </div>
          ) : null}

          {posterNotice ? (
            <div className="mt-4">
              <Notice
                tone={posterNotice.tone}
                onDismiss={() => setPosterNotice(null)}
              >
                {posterNotice.message}
                {posterNotice.url ? (
                  <>
                    {' '}
                    <a
                      href={posterNotice.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold underline underline-offset-4"
                    >
                      Open Canva design
                    </a>
                  </>
                ) : null}
              </Notice>
            </div>
          ) : null}

          <div className="mt-4 flex flex-col gap-3">
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleGeneratePoster}
                disabled={
                  disabled ||
                  posterBusy ||
                  Boolean(posterActionBusy) ||
                  videoBusy ||
                  aiUnavailable
                }
                className={PRIMARY_BUTTON}
              >
                {posterBusy ? (
                  <>
                    <Spinner />
                    Designing poster...
                  </>
                ) : posterFailure && nextRetryRoute ? (
                  'Try again'
                ) : posterFailure ? (
                  'Try AI poster again'
                ) : poster.blob ? (
                  'Generate a new AI poster'
                ) : (
                  'Generate AI poster'
                )}
              </button>
              {poster.blob ? (
                <>
                  <button
                    type="button"
                    onClick={() => setPosterEditorOpen((open) => !open)}
                    disabled={
                      disabled || posterBusy || Boolean(posterActionBusy)
                    }
                    className={SECONDARY_BUTTON}
                  >
                    {posterEditorOpen ? 'Close editor' : 'Edit poster'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPoster}
                    disabled={
                      disabled || posterBusy || Boolean(posterActionBusy)
                    }
                    className={SECONDARY_BUTTON}
                  >
                    Download PNG
                  </button>
                  <button
                    type="button"
                    onClick={handleSharePoster}
                    disabled={
                      disabled || posterBusy || Boolean(posterActionBusy)
                    }
                    className={SECONDARY_BUTTON}
                  >
                    {posterActionBusy === 'share' ? <Spinner /> : null}
                    Share PNG
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenImageInCanva}
                    disabled={
                      disabled || posterBusy || Boolean(posterActionBusy)
                    }
                    className={SECONDARY_BUTTON}
                    aria-label="Open poster in Canva"
                    title={posterCanvaHelp}
                  >
                    {posterActionBusy === 'canva' ? <Spinner /> : null}
                    {posterCanvaLabel}
                  </button>
                  <button
                    type="button"
                    onClick={handleFinalizeImage}
                    disabled={
                      disabled || posterBusy || Boolean(posterActionBusy)
                    }
                    className={SECONDARY_BUTTON}
                  >
                    Finalize image
                  </button>
                </>
              ) : null}
            </div>
            <p className="text-sm leading-relaxed text-ink-soft/85">
              {poster.blob
                ? 'Use Edit poster to fix text, add prices/handles or change the mood without using extra AI credits.'
                : 'Click Generate AI poster to create artwork from your Sarvam creative direction.'}
            </p>
            <p className="rounded-xl border border-amber-300/60 bg-amber-50/75 px-3 py-2 text-xs leading-relaxed text-amber-950">
              <strong className="font-semibold">AI limit note:</strong> Daily
              free AI poster generation allowance is limited. If generation
              reaches its cap or you want more variations, edit the poster
              below or open the preloaded prompt in ChatGPT, Claude or Gemini.
            </p>
          </div>

          {posterEditorOpen && poster.blob ? (
            <PosterEditor
              sourceBlob={rawPosterBlob || poster.blob}
              defaultHeadline={
                ad?.creativeDirection?.headline || ad?.idea?.title || ''
              }
              defaultSubtext={
                ad?.creativeDirection?.cta ||
                (socialHandles.instagram ? `DM ${socialHandles.instagram}` : '')
              }
              canReset={hasPosterEdits}
              onApply={handleApplyPosterEdit}
              onReset={handleResetPosterEdit}
              onClose={() => setPosterEditorOpen(false)}
            />
          ) : null}

          <details
            className="mt-4 rounded-2xl border border-ink/12 bg-white/70 p-4"
            open={Boolean(posterFailure)}
          >
            <summary className="cursor-pointer text-sm font-bold text-ink">
              Open prompt in ChatGPT, Claude or Gemini
            </summary>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Launch your Sarvam-crafted poster prompt preloaded directly in
              ChatGPT, Claude or Perplexity — no manual copy needed. For Gemini,
              we copy it automatically so you can paste right away.
            </p>
            <div className="mt-3 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => handleOpenPromptTool('chatgpt', 'ChatGPT')}
                className={SECONDARY_BUTTON}
              >
                Open in ChatGPT
              </button>
              <button
                type="button"
                onClick={() => handleOpenPromptTool('claude', 'Claude')}
                className={SECONDARY_BUTTON}
              >
                Open in Claude
              </button>
              <button
                type="button"
                onClick={() => handleOpenPromptTool('perplexity', 'Perplexity')}
                className={SECONDARY_BUTTON}
              >
                Open in Perplexity
              </button>
              <button
                type="button"
                onClick={() => handleOpenPromptTool('gemini', 'Gemini')}
                className={SECONDARY_BUTTON}
              >
                Open in Gemini
              </button>
              <button
                type="button"
                onClick={handleCopyPrompt}
                className={SECONDARY_BUTTON}
              >
                Copy prompt
              </button>
            </div>
            {promptNotice ? (
              <div className="mt-3">
                <Notice
                  tone={promptNotice.tone}
                  onDismiss={() => setPromptNotice(null)}
                >
                  {promptNotice.message}
                </Notice>
              </div>
            ) : null}
          </details>
        </article>

        <article className="ui-video-studio rounded-2xl border border-ink/12 bg-paper-light p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold tracking-[0.08em] text-coral-deep uppercase">
                Beta video
              </p>
              <h3 className="mt-1 font-editorial text-2xl leading-none text-ink sm:text-3xl">
                Gentle motion from your AI poster
              </h3>
            </div>
            <span className="ui-tag ui-tag-solid">Beta · Pre-release</span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            Basic vertical motion with a slow push-in and optional Sarvam
            voiceover. This is a pre-release feature still under development.
          </p>

          <div className="ui-video-frame mt-4 flex min-h-[280px] items-center justify-center overflow-hidden rounded-2xl border border-ink/20 bg-ink p-4">
            {video.url ? (
              <video
                controls
                playsInline
                preload="metadata"
                src={video.url}
                aria-label="Beta video preview"
                className="mx-auto block max-h-[380px] w-auto max-w-full rounded-xl bg-black"
              />
            ) : (
              <div className="flex aspect-[9/16] max-h-[300px] w-full max-w-[190px] flex-col items-center justify-center rounded-2xl border border-dashed border-paper-light/25 px-4 text-center text-paper-light">
                <span
                  aria-hidden="true"
                  className="grid h-12 w-12 place-items-center rounded-full bg-sun text-ink"
                >
                  <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
                    <path d="M9 7.5v9l7.5-4.5L9 7.5Z" fill="currentColor" />
                  </svg>
                </span>
                <p className="mt-3 text-sm leading-relaxed text-paper-light/78">
                  {videoBusy
                    ? 'Creating your beta video...'
                    : 'Your 9:16 beta video preview will appear here.'}
                </p>
                <p className="mt-1 font-mono text-sm tracking-wide text-paper-light/55">
                  720 x 1280 MP4
                </p>
              </div>
            )}
          </div>

          {video.restored ? (
            <p className="mt-2 text-sm text-ink-soft">
              Beta video restored from this browser for this saved ad.
              {video.includedVoiceover ? ' Voiceover was included.' : ''}
            </p>
          ) : null}

          <div className="mt-4 rounded-2xl border border-ink/10 bg-white/70 p-3.5">
            {voiceoverAvailable ? (
              <label className="flex items-start gap-3 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={includeVoiceover}
                  onChange={(event) =>
                    setIncludeVoiceover(event.target.checked)
                  }
                  disabled={disabled || videoBusy}
                  className="mt-0.5 h-4 w-4 accent-[#1f5145]"
                />
                <span>
                  Include the saved voiceover in the beta video
                  <span className="mt-0.5 block text-sm leading-relaxed text-ink-soft">
                    Leave unchecked to make a silent beta video from the
                    poster.
                  </span>
                </span>
              </label>
            ) : (
              <p className="text-sm leading-relaxed text-ink-soft">
                No voiceover audio is saved yet. Create one in the Voiceover
                section first if you want sound in the beta video.
              </p>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleCreateVideo}
              disabled={
                disabled ||
                videoBusy ||
                Boolean(videoActionBusy) ||
                posterBusy ||
                !poster.blob
              }
              className={PRIMARY_BUTTON}
            >
              {videoBusy ? (
                <>
                  <Spinner />
                  Creating beta video...
                </>
              ) : video.status === 'error' ? (
                'Try beta video again'
              ) : video.blob ? (
                'Recreate beta video'
              ) : (
                'Create beta video'
              )}
            </button>
            {video.blob ? (
              <>
                <button
                  type="button"
                  onClick={handleDownloadVideo}
                  disabled={
                    disabled || videoBusy || Boolean(videoActionBusy)
                  }
                  className={SECONDARY_BUTTON}
                >
                  Download MP4
                </button>
                <button
                  type="button"
                  onClick={handleShareVideo}
                  disabled={
                    disabled || videoBusy || Boolean(videoActionBusy)
                  }
                  className={SECONDARY_BUTTON}
                >
                  {videoActionBusy === 'share' ? <Spinner /> : null}
                  Share video
                </button>
                <button
                  type="button"
                  onClick={handleOpenVideoInCanva}
                  disabled={
                    disabled || videoBusy || Boolean(videoActionBusy)
                  }
                  className={SECONDARY_BUTTON}
                  aria-label="Open video in Canva"
                  title={videoCanvaHelp}
                >
                  {videoActionBusy === 'canva' ? <Spinner /> : null}
                  {videoCanvaLabel}
                </button>
                <button
                  type="button"
                  onClick={handleFinalizeVideo}
                  disabled={
                    disabled || videoBusy || Boolean(videoActionBusy)
                  }
                  className={SECONDARY_BUTTON}
                >
                  Finalize video
                </button>
              </>
            ) : null}
          </div>
          {!poster.blob ? (
            <p className="mt-2 text-sm text-ink-soft">
              Generate an AI poster first, then create the beta video.
            </p>
          ) : null}

          {video.status === 'error' && video.error ? (
            <div className="mt-3">
              <Notice tone="error">{video.error}</Notice>
            </div>
          ) : null}
          {videoNotice ? (
            <div className="mt-3">
              <Notice
                tone={videoNotice.tone}
                onDismiss={() => setVideoNotice(null)}
              >
                {videoNotice.message}
                {videoNotice.url ? (
                  <>
                    {' '}
                    <a
                      href={videoNotice.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold underline underline-offset-4"
                    >
                      Open Canva design
                    </a>
                  </>
                ) : null}
              </Notice>
            </div>
          ) : null}
        </article>

        <section
          aria-labelledby="canva-handoff-heading"
          className="rounded-2xl border border-ink/12 bg-[linear-gradient(135deg,rgba(185,220,232,0.45),rgba(255,250,240,0.92))] p-4 sm:p-5 lg:col-span-2"
        >
          <div className="grid gap-5 md:grid-cols-[minmax(0,190px)_minmax(0,1fr)]">
            <div>
              <div className="overflow-hidden rounded-2xl border border-ink/12 bg-paper-light shadow-sm">
                {poster.url ? (
                  <img
                    src={poster.url}
                    alt="Poster preview before opening in Canva"
                    className="block aspect-square w-full object-contain"
                  />
                ) : video.url ? (
                  <video
                    muted
                    playsInline
                    preload="metadata"
                    src={video.url}
                    aria-label="Beta video preview before opening in Canva"
                    className="block aspect-square w-full bg-ink object-contain"
                  />
                ) : (
                  <div className="flex aspect-square items-center justify-center bg-paper-light/80 p-4 text-center text-sm leading-relaxed text-ink-soft">
                    Preview your AI poster here before connecting Canva.
                  </div>
                )}
              </div>
              <p className="mt-2 text-center text-sm font-semibold text-ink-soft">
                Preview before Canva login
              </p>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="ui-kicker">Canva handoff</p>
                  <h3
                    id="canva-handoff-heading"
                    className="mt-1 font-editorial text-2xl leading-none text-ink sm:text-3xl"
                  >
                    Preview, connect once, then open the real design
                  </h3>
                </div>
                <span className="ui-tag">{canvaStateLabel}</span>
              </div>
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-soft">
                You can always preview your media here before signing in.
                Canva connection uses the official Canva login link from our
                server and opens the returned design edit link, never the
                Canva homepage. If Canva cannot import the file, AutoAd
                honestly downloads the PNG or MP4 and copies your caption.
              </p>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                {posterCanvaHelp}
              </p>
              {canvaStatus.message ? (
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                  {canvaStatus.message}
                </p>
              ) : null}

              <div className="mt-3 flex flex-wrap gap-2.5">
                {!canvaStatus.loading &&
                canvaStatus.configured &&
                !canvaReady ? (
                  <button
                    type="button"
                    onClick={handleCanvaConnect}
                    disabled={Boolean(canvaActionBusy)}
                    className={PRIMARY_BUTTON}
                  >
                    {canvaActionBusy === 'connect' ? <Spinner /> : null}
                    {canvaActionBusy === 'connect'
                      ? 'Opening Canva login...'
                      : 'Connect Canva'}
                  </button>
                ) : null}
                {canvaReady ? (
                  <button
                    type="button"
                    onClick={handleCanvaDisconnect}
                    disabled={Boolean(canvaActionBusy)}
                    className={SECONDARY_BUTTON}
                  >
                    {canvaActionBusy === 'disconnect' ? <Spinner /> : null}
                    Disconnect Canva
                  </button>
                ) : null}
                {!canvaStatus.loading && canvaStatus.configured ? (
                  <button
                    type="button"
                    onClick={handleRefreshCanvaStatus}
                    disabled={Boolean(canvaActionBusy)}
                    className={SECONDARY_BUTTON}
                  >
                    {canvaActionBusy === 'refresh' ? <Spinner /> : null}
                    {canvaActionBusy === 'refresh'
                      ? 'Checking Canva...'
                      : 'Refresh Canva status'}
                  </button>
                ) : null}
                {poster.blob ? (
                  <button
                    type="button"
                    onClick={handleOpenImageInCanva}
                    disabled={
                      disabled || posterBusy || Boolean(posterActionBusy)
                    }
                    className={SECONDARY_BUTTON}
                  >
                    {posterActionBusy === 'canva' ? <Spinner /> : null}
                    {canvaReady ? 'Send poster to Canva' : 'Download poster for Canva'}
                  </button>
                ) : null}
                {video.blob ? (
                  <button
                    type="button"
                    onClick={handleOpenVideoInCanva}
                    disabled={
                      disabled || videoBusy || Boolean(videoActionBusy)
                    }
                    className={SECONDARY_BUTTON}
                  >
                    {videoActionBusy === 'canva' ? <Spinner /> : null}
                    {canvaReady ? 'Send beta video to Canva' : 'Download beta video for Canva'}
                  </button>
                ) : null}
              </div>
              {canvaNotice ? (
                <div className="mt-3">
                  <Notice
                    tone={canvaNotice.tone}
                    onDismiss={() => setCanvaNotice(null)}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>{canvaNotice.message}</span>
                      {canvaReady && poster.blob ? (
                        <button
                          type="button"
                          onClick={handleOpenImageInCanva}
                          disabled={disabled || posterBusy || Boolean(posterActionBusy)}
                          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-xs font-bold text-paper hover:bg-cobalt"
                        >
                          {posterActionBusy === 'canva' ? <Spinner className="h-3.5 w-3.5" /> : null}
                          Open poster in Canva now
                        </button>
                      ) : null}
                    </div>
                  </Notice>
                </div>
              ) : null}
            </div>
          </div>
        </section>

        <section
          id="complete-post"
          aria-labelledby="complete-post-heading"
          className="ui-post-panel scroll-mt-24 rounded-2xl border border-ink/12 bg-paper-light p-5 sm:p-6 lg:col-span-2"
        >
          <p className="ui-kicker">Complete post</p>
          <h3
            id="complete-post-heading"
            className="mt-2 font-editorial text-2xl leading-none text-ink sm:text-3xl"
          >
            Finalize an image or video, then share the actual media
          </h3>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-ink-soft">
            Finalize the AI poster or beta video, add your social handles here,
            then share the real PNG or MP4 with your caption through your
            device share sheet or platform handoff. Direct unattended posting
            needs authorized platform APIs or a configured Postiz connection.
          </p>

          {finalizedPost ? (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="ui-tag ui-tag-solid">
                Finalized {finalizedPost.format === 'video' ? 'video' : 'image'}
              </span>
              <span className="ui-tag">
                {finalizedPost.format === 'video' ? 'Beta video · MP4' : 'AI poster · PNG'}
              </span>
            </div>
          ) : (
            <p className="ui-post-empty mt-4 rounded-xl border border-dashed border-ink/20 p-3 text-sm leading-relaxed text-ink-soft">
              Choose Finalize image or Finalize video to build the complete
              post here.
            </p>
          )}

          <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,230px)_minmax(0,1fr)]">
            <div>
              <p className="text-sm font-semibold text-ink">Post preview</p>
              <div className="ui-post-preview mt-2">
                {finalizedPost?.format === 'video' && video.url ? (
                  <video
                    controls
                    playsInline
                    preload="metadata"
                    src={video.url}
                    aria-label="Finalized beta video post preview"
                    className="mx-auto block max-h-[360px] w-auto max-w-full rounded-xl bg-black"
                  />
                ) : finalizedPost?.format === 'image' && poster.url ? (
                  <img
                    src={poster.url}
                    alt="Finalized AI poster for this post"
                    className="block w-full rounded-xl border border-ink/12"
                  />
                ) : (
                  <div className="ui-post-placeholder flex aspect-square items-center justify-center rounded-xl border border-dashed border-ink/20 p-4 text-center">
                    <p className="text-sm leading-relaxed text-ink-soft">
                      No finalized media yet.
                    </p>
                  </div>
                )}
              </div>
              {finalizedPost ? (
                <button
                  type="button"
                  onClick={handleDownloadPostMedia}
                  disabled={disabled || postBusy}
                  className={`${SECONDARY_BUTTON} mt-3 w-full`}
                >
                  Download{' '}
                  {finalizedPost.format === 'video' ? 'video' : 'image'}
                </button>
              ) : null}
            </div>

            <div className="min-w-0">
              <div className="flex items-baseline justify-between gap-3">
                <label
                  htmlFor="final-post-caption"
                  className="text-sm font-semibold text-ink"
                >
                  Post caption
                </label>
                <span className="text-sm text-ink-soft/60">
                  {postCaption.length}/{CAPTION_LIMIT}
                </span>
              </div>
              <textarea
                id="final-post-caption"
                name="finalPostCaption"
                value={postCaption}
                onChange={handlePostCaptionChange}
                maxLength={CAPTION_LIMIT}
                rows={5}
                disabled={disabled}
                placeholder="Write or edit the caption for your complete post."
                className={`mt-2 resize-y ${INPUT_CLASS}`}
              />

              <fieldset className="mt-3">
                <legend className="text-sm font-semibold text-ink">
                  Your social handles
                </legend>
                <p className="mt-0.5 text-sm leading-relaxed text-ink-soft">
                  Saved in this browser for this project and added under your
                  caption.
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {HANDLE_FIELDS.map((field) => (
                    <div key={field.key}>
                      <label
                        htmlFor={`post-handle-${field.key}`}
                        className="block text-sm font-medium text-ink-soft"
                      >
                        {field.label}
                      </label>
                      <input
                        id={`post-handle-${field.key}`}
                        name={`handle-${field.key}`}
                        type="text"
                        value={socialHandles[field.key]}
                        onChange={(event) =>
                          handleHandleChange(field.key, event.target.value)
                        }
                        maxLength={HANDLE_LIMIT}
                        inputMode={field.inputMode}
                        autoComplete="off"
                        spellCheck="false"
                        disabled={disabled}
                        placeholder={field.placeholder}
                        className={`mt-1.5 ${INPUT_CLASS}`}
                      />
                    </div>
                  ))}
                </div>
              </fieldset>

              <div className="mt-4">
                <p className="text-sm font-semibold tracking-wide text-ink-soft uppercase">
                  Complete post text
                </p>
                <div className="ui-post-text mt-1.5 overflow-x-auto rounded-xl border border-ink/12 bg-paper-light/70 p-3 text-sm leading-relaxed break-words whitespace-pre-wrap text-ink">
                  {completePostText ||
                    'Add a caption or a handle to preview the post text.'}
                </div>
              </div>

              {postNotice ? (
                <div className="mt-3">
                  <Notice
                    tone={postNotice.tone}
                    onDismiss={() => setPostNotice(null)}
                  >
                    {postNotice.message}
                  </Notice>
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleSharePost}
                  disabled={disabled || postBusy}
                  className={PRIMARY_BUTTON}
                >
                  {postBusy ? <Spinner /> : null}
                  Post on socials
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenPlatform('instagram')}
                  disabled={disabled || postBusy}
                  className={SECONDARY_BUTTON}
                >
                  <SocialPlatformIcon platform="instagram" className="h-4 w-4 shrink-0" />
                  Instagram
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenPlatform('whatsapp')}
                  disabled={disabled || postBusy}
                  className={SECONDARY_BUTTON}
                >
                  <SocialPlatformIcon platform="whatsapp" className="h-4 w-4 shrink-0" />
                  WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenPlatform('x')}
                  disabled={disabled || postBusy}
                  className={SECONDARY_BUTTON}
                >
                  <SocialPlatformIcon platform="x" className="h-4 w-4 shrink-0" />
                  X
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenPlatform('facebook')}
                  disabled={disabled || postBusy}
                  className={SECONDARY_BUTTON}
                >
                  <SocialPlatformIcon platform="facebook" className="h-4 w-4 shrink-0" />
                  Facebook
                </button>
                <button
                  type="button"
                  onClick={handleCopyPostImage}
                  disabled={disabled || postBusy}
                  className={SECONDARY_BUTTON}
                >
                  Copy image
                </button>
                <button
                  type="button"
                  onClick={handleCopyPostText}
                  disabled={disabled || postBusy}
                  className={SECONDARY_BUTTON}
                >
                  Copy caption
                </button>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft/80">
                Post on socials opens your device share sheet with the actual
                PNG or MP4 attached. Each platform button opens that site in a
                new tab (preloading text for WhatsApp and X), downloads the
                finalized media, and copies your caption so you can attach and
                post right away.
              </p>
            </div>
          </div>
        </section>
      </div>
    </section>
  )
}

export default AdMediaStudio
