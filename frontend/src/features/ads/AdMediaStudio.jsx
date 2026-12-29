import { useEffect, useRef, useState } from 'react'
import Notice from '../../components/Notice.jsx'
import Spinner from '../../components/Spinner.jsx'
import { ApiError } from '../../lib/api.js'
import {
  canShareFile,
  copyTextToClipboard,
  downloadBlob,
  shareOrDownload,
} from '../../lib/share.js'
import { requestVideoAd } from './api.js'
import {
  buildCanvaPosterSpec,
  buildCanvaVideoSpec,
  disconnectCanva,
  requestCanvaPosterImport,
  requestCanvaStatus,
  requestCanvaVideoImport,
  startCanvaConnect,
} from './canvaApi.js'
import {
  IMAGE_AD_TEMPLATES,
  canvasToBlob,
  drawImageAd,
  drawVideoOverlay,
  imageAdFilename,
  optimizePhotoForUpload,
  validatePhotoFile,
  videoAdFilename,
  waitForFonts,
} from './media.js'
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

const TEXT_BUTTON =
  'ui-quiet-link rounded-lg text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-50'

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

function loadImageElement(url) {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = url
  })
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

function fileForShare(blob, filename) {
  if (!blob || typeof File !== 'function') return null
  try {
    return new File([blob], filename, {
      type: blob.type || 'application/octet-stream',
    })
  } catch {
    return null
  }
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

function AdMediaStudio({
  projectId,
  ad,
  profile,
  voiceoverBlob,
  disabled = false,
}) {
  const [photo, setPhoto] = useState(null)
  const [photoError, setPhotoError] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const [storageNotice, setStorageNotice] = useState('')
  const [restoringMedia, setRestoringMedia] = useState(Boolean(projectId))
  const suggestedLayout = ad?.creativeDirection?.posterLayout
  const suggestedTemplateId = IMAGE_AD_TEMPLATES.some(
    (item) => item.id === suggestedLayout,
  )
    ? suggestedLayout
    : null
  const [templateState, setTemplateState] = useState(() => ({
    id: suggestedTemplateId || IMAGE_AD_TEMPLATES[0].id,
    suggested: suggestedTemplateId,
  }))
  if (templateState.suggested !== suggestedTemplateId) {
    setTemplateState((current) => ({
      id: suggestedTemplateId || current.id,
      suggested: suggestedTemplateId,
    }))
  }
  const templateId = templateState.id
  const [imageReady, setImageReady] = useState(false)
  const [imageError, setImageError] = useState('')
  const [imageBusy, setImageBusy] = useState(false)
  const [imageNotice, setImageNotice] = useState(null)
  const [audioChoice, setAudioChoice] = useState({ blob: null, include: false })
  const [video, setVideo] = useState({
    status: 'idle',
    url: '',
    blob: null,
    error: '',
    restored: false,
    includedVoiceover: false,
  })
  const [videoBusy, setVideoBusy] = useState(false)
  const [videoNotice, setVideoNotice] = useState(null)
  const [canvaStatus, setCanvaStatus] = useState({
    loading: true,
    configured: false,
    connected: false,
    expired: false,
    videoTemplateConfigured: false,
    message: 'Checking Canva connection...',
  })
  const [canvaActionBusy, setCanvaActionBusy] = useState('')
  const [canvaNotice, setCanvaNotice] = useState(readCanvaCallbackNotice)

  const [socialHandles, setSocialHandles] = useState(() =>
    getSocialHandles(projectId),
  )
  const [postCaption, setPostCaption] = useState(() => defaultPostCaption(ad))
  const postCaptionRef = useRef(defaultPostCaption(ad))
  const [finalizedPost, setFinalizedPost] = useState(null)
  const finalizedPostRef = useRef(null)
  const [finalImageBlob, setFinalImageBlob] = useState(null)
  const [finalImageUrl, setFinalImageUrl] = useState('')
  const [postNotice, setPostNotice] = useState(null)
  const [postBusy, setPostBusy] = useState(false)

  const mountedRef = useRef(true)
  const fileInputRef = useRef(null)
  const imageCanvasRef = useRef(null)
  const photoUrlRef = useRef('')
  const videoUrlRef = useRef('')
  const finalImageUrlRef = useRef('')
  const photoLoadTokenRef = useRef(0)
  const videoAbortRef = useRef(null)
  const initialAdUpdatedAtRef = useRef(ad?.updatedAt)
  const previousAdVersionRef = useRef(ad?.updatedAt)
  const previousVoiceoverRef = useRef(voiceoverBlob)

  const imageFilename = imageAdFilename(ad, templateId)
  const videoFilename = videoAdFilename(ad)
  const canvaReady = Boolean(
    !canvaStatus.loading &&
      canvaStatus.configured &&
      canvaStatus.connected &&
      !canvaStatus.expired,
  )
  const canvaButtonLabel = canvaReady ? 'Open in Canva' : 'Download for Canva'
  const imageCanvaHelp = canvaReady
    ? 'Opens this poster in Canva as an editable layered design when possible and copies your caption. If Canva cannot finish, the PNG is downloaded as a fallback.'
    : canvaStatus.configured
      ? 'Downloads the PNG and copies your caption. Connect Canva to open editable posters directly; you can still upload the downloaded file in Canva.'
      : 'Downloads the PNG and copies your caption. Canva does not currently receive AutoAd designs as editable canvases without Canva Connect API credentials; upload the downloaded file in Canva to edit it.'
  const videoCanvaHelp = canvaReady
    ? canvaStatus.videoTemplateConfigured
      ? 'Uploads the MP4 to Canva and opens your configured Brand Template with editable text fields. Copies your caption. If Canva cannot finish, the MP4 is downloaded as a fallback.'
      : 'Uploads the MP4 to Canva projects and copies your caption. Editable video text needs a configured Canva Brand Template; otherwise the MP4 is downloaded as a fallback.'
    : canvaStatus.configured
      ? 'Downloads the MP4 and copies your caption. Connect Canva to upload videos directly; you can still upload the downloaded file in Canva.'
      : 'Downloads the MP4 and copies your caption. Canva does not currently receive AutoAd videos as editable timelines without Canva Connect API credentials; upload the downloaded file in Canva to edit it.'
  const includeVoiceover = voiceoverBlob
    ? audioChoice.blob === voiceoverBlob
      ? audioChoice.include
      : video.status === 'ready'
        ? Boolean(video.includedVoiceover)
        : true
    : false
  const completePostText = buildCompletePostText({
    caption: postCaption,
    handles: socialHandles,
  })
  const finalizedTemplate = finalizedPost?.templateId
    ? IMAGE_AD_TEMPLATES.find((item) => item.id === finalizedPost.templateId)
    : null
  const finalizedTemplateChanged =
    finalizedPost?.format === 'image' &&
    Boolean(finalizedPost.templateId) &&
    finalizedPost.templateId !== templateId

  function releasePhotoUrl() {
    if (photoUrlRef.current) {
      revokeTempUrl(photoUrlRef.current)
      photoUrlRef.current = ''
    }
  }

  function releaseVideoUrl() {
    if (videoUrlRef.current) {
      revokeTempUrl(videoUrlRef.current)
      videoUrlRef.current = ''
    }
  }

  function releaseFinalImageUrl() {
    if (finalImageUrlRef.current) {
      revokeTempUrl(finalImageUrlRef.current)
      finalImageUrlRef.current = ''
    }
  }

  function clearFinalizedPostState() {
    finalizedPostRef.current = null
    setFinalizedPost(null)
    releaseFinalImageUrl()
    setFinalImageUrl('')
    setFinalImageBlob(null)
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
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      photoLoadTokenRef.current += 1
      videoAbortRef.current?.abort()
      releasePhotoUrl()
      releaseVideoUrl()
      releaseFinalImageUrl()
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
          message: 'Canva status is unavailable right now. Download for Canva still works.',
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

  async function handleCanvaConnect() {
    if (canvaActionBusy) return
    setCanvaActionBusy('connect')
    setCanvaNotice(null)
    try {
      const result = await startCanvaConnect({
        returnTo: currentCanvaReturnTo(),
      })
      const authorizeUrl = safeExternalUrl(result?.authorize_url)
      if (!authorizeUrl) {
        setCanvaNotice({
          tone: 'error',
          message: 'Canva did not return a sign-in link. Try again.',
        })
        return
      }
      if (typeof window !== 'undefined' && window.location) {
        window.location.assign(authorizeUrl)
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

  // Restore photo, video and finalized post details from this browser.
  useEffect(() => {
    let cancelled = false
    const tokenAtStart = photoLoadTokenRef.current
    const initialAdUpdatedAt = initialAdUpdatedAtRef.current

    async function restoreMedia() {
      if (!projectId || !ad?.id) {
        if (!cancelled && mountedRef.current) setRestoringMedia(false)
        return
      }

      try {
        let photoEntry = null
        let videoEntry = null
        let finalImageEntry = null
        try {
          ;[photoEntry, videoEntry, finalImageEntry] = await Promise.all([
            getStoredMedia(projectId, ad.id, MEDIA_KINDS.photo),
            getStoredMedia(projectId, ad.id, MEDIA_KINDS.video),
            getStoredMedia(projectId, ad.id, MEDIA_KINDS.finalImage),
          ])
        } catch {
          photoEntry = null
          videoEntry = null
          finalImageEntry = null
        }
        if (cancelled || !mountedRef.current) return

        if (photoEntry?.blob && photoLoadTokenRef.current === tokenAtStart) {
          const previewUrl = makeTempUrl(photoEntry.blob)
          if (previewUrl) {
            const image = await loadImageElement(previewUrl)
            if (cancelled || !mountedRef.current) {
              revokeTempUrl(previewUrl)
              return
            }
            if (photoLoadTokenRef.current === tokenAtStart) {
              if (!image || !image.naturalWidth || !image.naturalHeight) {
                revokeTempUrl(previewUrl)
                deleteStoredMedia(projectId, ad.id, MEDIA_KINDS.photo)
              } else {
                releasePhotoUrl()
                photoUrlRef.current = previewUrl
                const meta = photoEntry.meta || {}
                let uploadFile = photoEntry.blob
                if (typeof File === 'function') {
                  try {
                    uploadFile = new File(
                      [photoEntry.blob],
                      meta.uploadName ||
                        photoEntry.name ||
                        'product-photo.jpg',
                      {
                        type:
                          photoEntry.blob.type ||
                          photoEntry.type ||
                          'image/jpeg',
                      },
                    )
                  } catch {
                    uploadFile = photoEntry.blob
                  }
                }
                setPhoto({
                  file: uploadFile,
                  image,
                  previewUrl,
                  name: meta.name || photoEntry.name || 'Saved photo',
                  optimized: Boolean(meta.optimized),
                  width: image.naturalWidth,
                  height: image.naturalHeight,
                  restored: true,
                })
              }
            } else {
              revokeTempUrl(previewUrl)
            }
          }
        }

        let restoredVideo = false
        if (videoEntry?.blob) {
          const meta = videoEntry.meta || {}
          const matchesVersion =
            !meta.adUpdatedAt ||
            !initialAdUpdatedAt ||
            meta.adUpdatedAt === initialAdUpdatedAt
          if (matchesVersion) {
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
                includedVoiceover: Boolean(meta.includedVoiceover),
              })
              restoredVideo = true
            }
          } else {
            deleteStoredMedia(projectId, ad.id, MEDIA_KINDS.video)
          }
        }

        const savedFinal = getFinalPost(projectId, ad.id)
        if (savedFinal) {
          const matchesVersion =
            !savedFinal.adUpdatedAt ||
            !initialAdUpdatedAt ||
            savedFinal.adUpdatedAt === initialAdUpdatedAt
          const hasMedia =
            savedFinal.format === 'video'
              ? restoredVideo
              : Boolean(finalImageEntry?.blob)
          if (matchesVersion && hasMedia) {
            finalizedPostRef.current = savedFinal
            setFinalizedPost(savedFinal)
            if (savedFinal.caption) {
              postCaptionRef.current = savedFinal.caption
              setPostCaption(savedFinal.caption)
            }
            if (
              savedFinal.format === 'image' &&
              savedFinal.templateId &&
              IMAGE_AD_TEMPLATES.some(
                (item) => item.id === savedFinal.templateId,
              )
            ) {
              setTemplateState((current) => ({
                ...current,
                id: savedFinal.templateId,
              }))
            }
            if (savedFinal.format === 'image' && finalImageEntry?.blob) {
              const url = makeTempUrl(finalImageEntry.blob)
              releaseFinalImageUrl()
              finalImageUrlRef.current = url
              setFinalImageUrl(url)
              setFinalImageBlob(finalImageEntry.blob)
            }
          } else {
            removeFinalPost(projectId, ad.id)
            deleteStoredMedia(projectId, ad.id, MEDIA_KINDS.finalImage)
          }
        } else if (finalImageEntry?.blob) {
          deleteStoredMedia(projectId, ad.id, MEDIA_KINDS.finalImage)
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

  // A saved ad text change belongs to a new ad version. Old media is cleared.
  useEffect(() => {
    const nextVersion = ad?.updatedAt
    if (previousAdVersionRef.current === nextVersion) return
    previousAdVersionRef.current = nextVersion
    if (!mountedRef.current) return
    invalidateVideo()
    resetFinalizedPost({ resetCaption: true })
  }, [ad?.updatedAt])

  // Keep the voiceover checkbox in sync without deleting restored video.
  useEffect(() => {
    const previous = previousVoiceoverRef.current
    if (previous === voiceoverBlob) return
    previousVoiceoverRef.current = voiceoverBlob
    if (!mountedRef.current) return
    if (previous && (!voiceoverBlob || previous !== voiceoverBlob)) {
      invalidateVideo()
      return
    }
    if (!previous && voiceoverBlob) {
      setAudioChoice({
        blob: voiceoverBlob,
        include:
          video.status === 'ready'
            ? Boolean(video.includedVoiceover)
            : true,
      })
    }
  }, [voiceoverBlob])

  useEffect(() => {
    if (!photo?.image || !imageCanvasRef.current) {
      setImageReady(false)
      return undefined
    }
    let cancelled = false
    setImageReady(false)
    setImageError('')

    waitForFonts().then(() => {
      if (cancelled || !mountedRef.current || !imageCanvasRef.current) return
      try {
        drawImageAd(imageCanvasRef.current, {
          templateId,
          image: photo.image,
          ad,
          profile,
          language: ad?.language,
        })
        setImageReady(true)
      } catch {
        setImageError(
          'Could not draw the image ad preview. Try another photo or template.',
        )
      }
    })

    return () => {
      cancelled = true
    }
  }, [photo, templateId, ad, profile])

  function handleChoosePhotoClick() {
    fileInputRef.current?.click()
  }

  async function handlePhotoChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    setPhotoError('')
    setImageNotice(null)
    setVideoNotice(null)
    setStorageNotice('')
    if (!file || disabled) return

    const validationError = validatePhotoFile(file)
    if (validationError) {
      setPhotoError(validationError)
      return
    }

    const token = photoLoadTokenRef.current + 1
    photoLoadTokenRef.current = token
    setPhotoBusy(true)
    let originalUrl = ''
    try {
      originalUrl = makeTempUrl(file)
      if (!originalUrl) {
        setPhotoError(
          'Photo preview is not supported in this browser. Try a newer browser.',
        )
        return
      }
      const nextImage = await loadImageElement(originalUrl)
      if (!mountedRef.current || photoLoadTokenRef.current !== token) {
        revokeTempUrl(originalUrl)
        return
      }
      if (!nextImage || !nextImage.naturalWidth || !nextImage.naturalHeight) {
        revokeTempUrl(originalUrl)
        setPhotoError(
          'Could not read that photo. Choose another JPG, PNG or WebP image.',
        )
        return
      }

      const optimized = await optimizePhotoForUpload(file, nextImage)
      if (!mountedRef.current || photoLoadTokenRef.current !== token) {
        revokeTempUrl(originalUrl)
        return
      }

      releasePhotoUrl()
      photoUrlRef.current = originalUrl
      setPhoto({
        file: optimized.file,
        image: nextImage,
        previewUrl: originalUrl,
        name: file.name || 'product-photo',
        optimized: optimized.optimized,
        width: optimized.width,
        height: optimized.height,
        restored: false,
      })
      invalidateVideo()
      resetFinalizedPost({ resetCaption: false })

      if (projectId && ad?.id) {
        const blob = optimized.blob || file
        const saved = await putStoredMedia(
          projectId,
          ad.id,
          MEDIA_KINDS.photo,
          blob,
          {
            name: file.name || 'product-photo',
            uploadName: optimized.file?.name || file.name || 'product-photo.jpg',
            optimized: optimized.optimized,
            type: blob.type || file.type || 'image/jpeg',
          },
        )
        if (mountedRef.current && !saved) {
          setStorageNotice(
            "Your photo is ready now, but this browser couldn't save it for later. It will be cleared when you leave this page.",
          )
        }
      }
    } catch {
      revokeTempUrl(originalUrl)
      if (mountedRef.current && photoLoadTokenRef.current === token) {
        setPhotoError('Could not read that photo. Choose another image.')
      }
    } finally {
      if (mountedRef.current) setPhotoBusy(false)
    }
  }

  function handleRemovePhoto() {
    photoLoadTokenRef.current += 1
    releasePhotoUrl()
    setPhoto(null)
    setImageReady(false)
    setPhotoError('')
    setImageError('')
    setImageNotice(null)
    setVideoNotice(null)
    setStorageNotice('')
    invalidateVideo()
    resetFinalizedPost({ resetCaption: false })
    if (projectId && ad?.id) {
      deleteStoredMedia(projectId, ad.id, MEDIA_KINDS.photo)
    }
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function drawCurrentImage() {
    if (!imageCanvasRef.current || !photo?.image) {
      throw new Error('Choose a product photo first.')
    }
    await waitForFonts()
    drawImageAd(imageCanvasRef.current, {
      templateId,
      image: photo.image,
      ad,
      profile,
      language: ad?.language,
    })
    return canvasToBlob(imageCanvasRef.current, 'image/png')
  }

  async function handleDownloadImage() {
    if (disabled || imageBusy || !photo) return
    setImageBusy(true)
    setImageNotice(null)
    try {
      const blob = await drawCurrentImage()
      const ok = downloadBlob(blob, imageFilename)
      if (!ok) {
        setImageNotice({
          tone: 'error',
          message: 'Could not start the download in this browser.',
        })
        return
      }
      setImageNotice({ tone: 'info', message: 'Image downloaded.' })
    } catch (caught) {
      setImageNotice({
        tone: 'error',
        message:
          caught instanceof Error
            ? caught.message
            : 'Could not prepare the image. Please try again.',
      })
    } finally {
      if (mountedRef.current) setImageBusy(false)
    }
  }

  async function handleShareImage() {
    if (disabled || imageBusy || !photo) return
    setImageBusy(true)
    setImageNotice(null)
    try {
      const blob = await drawCurrentImage()
      const result = await shareOrDownload(blob, {
        filename: imageFilename,
        title: ad?.occasion || 'AutoAd image ad',
        text: `${profile?.businessName || 'AutoAd'} · ${ad?.occasion || ''}`.trim(),
      })
      if (result.status === 'shared') {
        setImageNotice({ tone: 'info', message: 'Image shared.' })
      } else if (result.status === 'downloaded') {
        setImageNotice({ tone: 'info', message: result.message })
      } else if (result.status === 'error') {
        setImageNotice({ tone: 'error', message: result.message })
      }
    } catch (caught) {
      setImageNotice({
        tone: 'error',
        message:
          caught instanceof Error
            ? caught.message
            : 'Could not prepare the image. Please try again.',
      })
    } finally {
      if (mountedRef.current) setImageBusy(false)
    }
  }

  async function handleOpenImageInCanva() {
    if (disabled || imageBusy || !photo) return
    setImageBusy(true)
    setImageNotice(null)
    try {
      const blob = await drawCurrentImage()
      if (!mountedRef.current) return

      if (canvaReady) {
        try {
          const result = await requestCanvaPosterImport({
            pngBlob: blob,
            photoBlob: photo.file,
            spec: buildCanvaPosterSpec({ ad, profile, templateId }),
          })
          if (!mountedRef.current) return
          const editUrl = safeExternalUrl(result?.edit_url)
          if (editUrl) {
            const opened = openExternalUrl(editUrl)
            const copied = await copyTextToClipboard(currentCompletePostText())
            if (!mountedRef.current) return
            setImageNotice({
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
          const downloaded = downloadBlob(blob, imageFilename)
          const copied = await copyTextToClipboard(currentCompletePostText())
          if (!mountedRef.current) return
          if (!downloaded) {
            setImageNotice({
              tone: 'error',
              message:
                'Could not download the image for Canva. Use Download PNG, then upload it in Canva.',
            })
            return
          }
          setImageNotice({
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
          const downloaded = downloadBlob(blob, imageFilename)
          const copied = await copyTextToClipboard(currentCompletePostText())
          if (!mountedRef.current) return
          if (!downloaded) {
            setImageNotice({
              tone: 'error',
              message:
                'Could not download the image for Canva. Use Download PNG, then upload it in Canva.',
            })
            return
          }
          setImageNotice({
            tone: 'warning',
            message: `Canva handoff: image downloaded${copied ? ' and caption copied' : ''}. ${reason} Use the downloaded PNG in Canva instead.`,
          })
          return
        }
      }

      const downloaded = downloadBlob(blob, imageFilename)
      const copied = await copyTextToClipboard(currentCompletePostText())
      if (!mountedRef.current) return
      if (!downloaded) {
        setImageNotice({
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
        : ' Direct loading into an editable Canva canvas needs Canva Connect API credentials, which are not configured. Upload the PNG in Canva to edit it.'
      setImageNotice({
        tone: 'info',
        message: copied
          ? `Canva handoff: image downloaded and caption copied.${suffix}`
          : `Canva handoff: image downloaded.${suffix}`,
      })
    } catch (caught) {
      setImageNotice({
        tone: 'error',
        message:
          caught instanceof Error
            ? caught.message
            : 'Could not prepare the image for Canva. Please try again.',
      })
    } finally {
      if (mountedRef.current) setImageBusy(false)
    }
  }

  async function handleFinalizeImage() {
    if (disabled || imageBusy || !photo || !imageReady) return
    setImageBusy(true)
    setImageNotice(null)
    setPostNotice(null)
    try {
      const blob = await drawCurrentImage()
      if (!mountedRef.current) return
      const caption = postCaptionRef.current.trim()
        ? postCaptionRef.current
        : defaultPostCaption(ad)
      if (caption !== postCaptionRef.current) {
        postCaptionRef.current = caption
        setPostCaption(caption)
      }
      const templateName =
        IMAGE_AD_TEMPLATES.find((item) => item.id === templateId)?.name || ''
      const meta = {
        format: 'image',
        templateId,
        caption,
        finalizedAt: new Date().toISOString(),
        adUpdatedAt: typeof ad?.updatedAt === 'string' ? ad.updatedAt : '',
      }
      const url = makeTempUrl(blob)
      releaseFinalImageUrl()
      finalImageUrlRef.current = url
      setFinalImageUrl(url)
      setFinalImageBlob(blob)
      finalizedPostRef.current = meta
      setFinalizedPost(meta)

      let saveMessage = ''
      if (projectId && ad?.id) {
        const [stored, savedMeta] = await Promise.all([
          putStoredMedia(projectId, ad.id, MEDIA_KINDS.finalImage, blob, {
            templateId,
            templateName,
            name: imageFilename,
          }),
          Promise.resolve(saveFinalPost(projectId, ad.id, meta)),
        ])
        if (!stored || !savedMeta.ok) {
          saveMessage =
            savedMeta.message ||
            'Image finalized for this visit, but this browser could not save it for later.'
        }
      }
      if (!mountedRef.current) return
      setImageNotice({
        tone: 'info',
        message: 'Image finalized. Complete your post below.',
      })
      if (saveMessage) {
        setPostNotice({ tone: 'warning', message: saveMessage })
      }
      scrollToCompletePost()
    } catch (caught) {
      setImageNotice({
        tone: 'error',
        message:
          caught instanceof Error
            ? caught.message
            : 'Could not finalize the image. Please try again.',
      })
    } finally {
      if (mountedRef.current) setImageBusy(false)
    }
  }

  function videoScenes() {
    const planned = ad?.creativeDirection?.videoScenes
    if (Array.isArray(planned) && planned.length >= 3) {
      return planned.slice(0, 4)
    }
    const headline = String(
      ad?.idea?.title || ad?.content?.instagramCaption || ad?.occasion || '',
    )
      .replace(/(^|\s)#[^\s#]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    const subhead = String(
      ad?.content?.whatsappMessage || ad?.content?.voiceoverScript || '',
    )
      .replace(/\s+/g, ' ')
      .trim()
    const close = String(
      ad?.content?.voiceoverScript || ad?.content?.instagramCaption || '',
    )
      .replace(/\s+/g, ' ')
      .trim()
    return [
      { kicker: '01', text: headline || ad?.occasion || 'Your ad' },
      { kicker: '02', text: subhead || headline || ad?.occasion || 'Your product' },
      { kicker: '03', text: close || subhead || headline || ad?.occasion || 'Shop now' },
    ]
  }

  async function drawOverlayBlobs() {
    const scenes = videoScenes()
    const blobs = []
    for (let index = 0; index < scenes.length; index += 1) {
      const canvas = document.createElement('canvas')
      drawVideoOverlay(canvas, {
        ad,
        profile,
        language: ad?.language,
        scene: scenes[index],
        sceneIndex: index,
        sceneCount: scenes.length,
      })
      blobs.push(await canvasToBlob(canvas, 'image/png'))
    }
    return blobs
  }

  async function handleCreateVideo() {
    if (disabled || videoBusy || !photo?.file) return
    invalidateVideo()
    setVideoBusy(true)
    setVideoNotice(null)
    const controller = new AbortController()
    videoAbortRef.current = controller

    try {
      await waitForFonts()
      const overlayBlobs = await drawOverlayBlobs()
      const audioBlob =
        includeVoiceover && voiceoverBlob ? voiceoverBlob : undefined
      const blob = await requestVideoAd({
        photo: photo.file,
        overlayBlobs,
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
          },
        )
        if (mountedRef.current && !saved) {
          setStorageNotice(
            "Your video is ready now, but this browser couldn't save it for later. Download it if you want to keep it.",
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
            : 'Could not create the video ad right now. Please try again.',
        restored: false,
        includedVoiceover: false,
      })
    } finally {
      if (videoAbortRef.current === controller) videoAbortRef.current = null
      if (mountedRef.current) setVideoBusy(false)
    }
  }

  async function handleDownloadVideo() {
    if (!video.blob || videoBusy) return
    setVideoNotice(null)
    const ok = downloadBlob(video.blob, videoFilename)
    if (!ok) {
      setVideoNotice({
        tone: 'error',
        message: 'Could not start the download in this browser.',
      })
      return
    }
    setVideoNotice({ tone: 'info', message: 'Video downloaded.' })
  }

  async function handleShareVideo() {
    if (!video.blob || videoBusy) return
    setVideoNotice(null)
    const result = await shareOrDownload(video.blob, {
      filename: videoFilename,
      title: ad?.occasion || 'AutoAd video ad',
      text: `${profile?.businessName || 'AutoAd'} · ${ad?.occasion || ''}`.trim(),
    })
    if (result.status === 'shared') {
      setVideoNotice({ tone: 'info', message: 'Video shared.' })
    } else if (result.status === 'downloaded') {
      setVideoNotice({ tone: 'info', message: result.message })
    } else if (result.status === 'error') {
      setVideoNotice({ tone: 'error', message: result.message })
    }
  }

  async function handleOpenVideoInCanva() {
    if (!video.blob || videoBusy) return
    setVideoNotice(null)
    setVideoBusy(true)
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
        : ' Direct loading into an editable Canva video timeline needs Canva Connect API credentials, which are not configured. Upload the MP4 in Canva to edit it.'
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
      if (mountedRef.current) setVideoBusy(false)
    }
  }

  function handleFinalizeVideo() {
    if (disabled || videoBusy || !video.blob) return
    const caption = postCaptionRef.current.trim()
      ? postCaptionRef.current
      : defaultPostCaption(ad)
    if (caption !== postCaptionRef.current) {
      postCaptionRef.current = caption
      setPostCaption(caption)
    }
    const meta = {
      format: 'video',
      templateId: '',
      caption,
      finalizedAt: new Date().toISOString(),
      adUpdatedAt: typeof ad?.updatedAt === 'string' ? ad.updatedAt : '',
    }
    releaseFinalImageUrl()
    setFinalImageUrl('')
    setFinalImageBlob(null)
    if (projectId && ad?.id) {
      deleteStoredMedia(projectId, ad.id, MEDIA_KINDS.finalImage)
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
      if (!saved.ok) {
        setPostNotice({
          tone: 'warning',
          message: saved.message,
        })
      }
    }
    scrollToCompletePost()
  }

  function handleAudioChoiceChange(event) {
    setAudioChoice({ blob: voiceoverBlob, include: event.target.checked })
    invalidateVideo()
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
      if (!saved.ok) {
        setPostNotice({ tone: 'warning', message: saved.message })
      }
    }
  }

  function handleHandleChange(field, value) {
    const clean = value.slice(0, HANDLE_LIMIT)
    const next = { ...socialHandles, [field]: clean }
    setSocialHandles(next)
    if (projectId) {
      const saved = saveSocialHandles(projectId, next)
      if (!saved.ok) {
        setPostNotice({ tone: 'warning', message: saved.message })
      }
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
          error: 'Create the video again, then finalize it for this post.',
        }
      }
      return {
        blob: video.blob,
        filename: videoFilename,
        kind: 'video',
        label: 'Video',
      }
    }
    if (!finalImageBlob) {
      return { error: 'Finalize this image again to rebuild the post media.' }
    }
    return {
      blob: finalImageBlob,
      filename: imageAdFilename(ad, meta.templateId || templateId),
      kind: 'image',
      label: 'Image',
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
          message: 'Post shared using your device share sheet.',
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
    setPostNotice(null)

    if (platform === 'whatsapp') {
      const opened = openExternalUrl(
        buildWhatsAppShareUrl(socialHandles.whatsapp, text),
      )
      const downloaded = downloadBlob(media.blob, media.filename)
      if (!opened) {
        setPostNotice({
          tone: 'error',
          message:
            'Could not open WhatsApp. Allow pop-ups for AutoAd and try again.',
        })
        return
      }
      setPostNotice({
        tone: 'info',
        message: downloaded
          ? `WhatsApp opened with your post text. The ${media.kind} was also downloaded so you can attach it in the chat.`
          : 'WhatsApp opened with your post text. Attach the finalized media from the preview.',
      })
      return
    }

    if (platform === 'x') {
      const opened = openExternalUrl(
        buildXShareUrl(text, socialHandles.x),
      )
      const downloaded = downloadBlob(media.blob, media.filename)
      if (!opened) {
        setPostNotice({
          tone: 'error',
          message: 'Could not open X. Allow pop-ups for AutoAd and try again.',
        })
        return
      }
      setPostNotice({
        tone: 'info',
        message: downloaded
          ? `X opened with your post text. The ${media.kind} was also downloaded so you can attach it.`
          : 'X opened with your post text. Attach the finalized media from the preview.',
      })
      return
    }

    if (platform !== 'instagram' && platform !== 'facebook') return
    const label = PLATFORM_LABELS[platform]
    const siteUrl = SOCIAL_SITES[platform]

    const shareFile = fileForShare(media.blob, media.filename)
    if (shareFile && canShareFile(shareFile)) {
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
            message: `Shared using your device share sheet. Pick ${label} there.`,
          })
        } else if (result.status === 'downloaded') {
          const copied = await copyTextToClipboard(text)
          const opened = openExternalUrl(siteUrl)
          setPostNotice({
            tone: opened ? 'info' : 'error',
            message: opened
              ? `Caption copied and ${media.kind} downloaded. Attach the file in ${label} to post it.`
              : `The ${media.kind} was downloaded, but ${label} could not open. Allow pop-ups for AutoAd and open ${label} yourself.`,
          })
          if (!copied && opened) {
            setPostNotice({
              tone: 'warning',
              message: `Opened ${label} and downloaded the ${media.kind}, but the caption could not be copied. Copy it from above.`,
            })
          }
        } else if (result.status === 'error') {
          setPostNotice({ tone: 'error', message: result.message })
        }
      } catch {
        setPostNotice({
          tone: 'error',
          message: `Could not prepare ${label} right now. Please try again.`,
        })
      } finally {
        if (mountedRef.current) setPostBusy(false)
      }
      return
    }

    const opened = openExternalUrl(siteUrl)
    const downloaded = downloadBlob(media.blob, media.filename)
    const copied = await copyTextToClipboard(text)
    if (!opened) {
      setPostNotice({
        tone: 'error',
        message: `Could not open ${label} in a new tab. Allow pop-ups for AutoAd and try again.`,
      })
      return
    }
    if (downloaded && copied) {
      setPostNotice({
        tone: 'info',
        message: `Opened ${label}. The ${media.kind} was downloaded and the caption was copied. Attach the file and paste the caption to post.`,
      })
    } else if (downloaded) {
      setPostNotice({
        tone: 'info',
        message: `Opened ${label} and downloaded the ${media.kind}. Copy the caption from above and attach the file to post.`,
      })
    } else {
      setPostNotice({
        tone: 'warning',
        message: `Opened ${label}, but the ${media.kind} could not be downloaded automatically. Use the download button in the preview.`,
      })
    }
  }

  return (
    <section
      aria-labelledby="photo-ads-heading"
      className="ui-card ui-card-accent mt-4 rounded-2xl border border-ink/12 bg-white p-5 shadow-sm sm:p-6"
    >
      <p className="ui-kicker">Photo ads</p>
      <h2
        id="photo-ads-heading"
        className="mt-2 scroll-mt-24 text-lg font-semibold tracking-tight text-ink"
      >
        Add a product photo
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-ink-soft">
        Turn one product photo into a square image ad or a short vertical video
        ad. Both use the saved ad text and your business name.
      </p>

      <div className="mt-4 rounded-2xl border border-ink/10 bg-paper-light/60 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">
              Canva direct editing (optional)
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">
              {canvaStatus.loading
                ? 'Checking Canva connection...'
                : canvaStatus.message ||
                  (canvaReady
                    ? 'Canva is connected for direct poster and video handoff.'
                    : 'Download for Canva remains available.')}
            </p>
          </div>
          {!canvaStatus.loading && canvaStatus.configured ? (
            canvaReady ? (
              <button
                type="button"
                onClick={handleCanvaDisconnect}
                disabled={Boolean(canvaActionBusy)}
                className={SECONDARY_BUTTON}
              >
                {canvaActionBusy === 'disconnect' ? <Spinner /> : null}
                Disconnect Canva
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCanvaConnect}
                disabled={Boolean(canvaActionBusy)}
                className={SECONDARY_BUTTON}
              >
                {canvaActionBusy === 'connect' ? <Spinner /> : null}
                {canvaStatus.expired ? 'Reconnect Canva' : 'Connect Canva'}
              </button>
            )
          ) : null}
        </div>
        {canvaReady ? (
          <p className="mt-2 text-xs leading-relaxed text-ink-soft/80">
            {canvaStatus.videoTemplateConfigured
              ? 'Posters open as editable designs in Canva. Videos open in your configured Canva Brand Template with editable text fields.'
              : 'Posters open as editable designs in Canva. Videos upload to Canva projects, and editable video text needs a configured Brand Template.'}
          </p>
        ) : null}
        {canvaNotice ? (
          <div className="mt-3">
            <Notice
              tone={canvaNotice.tone}
              onDismiss={() => setCanvaNotice(null)}
            >
              {canvaNotice.message}
            </Notice>
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <input
          ref={fileInputRef}
          id="product-photo-input"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handlePhotoChange}
          disabled={disabled || photoBusy}
          className="sr-only"
        />
        <button
          type="button"
          onClick={handleChoosePhotoClick}
          disabled={disabled || imageBusy || photoBusy}
          className={SECONDARY_BUTTON}
        >
          {photoBusy ? (
            <>
              <Spinner />
              Preparing photo...
            </>
          ) : photo ? (
            'Change photo'
          ) : (
            'Choose photo'
          )}
        </button>
        {photo ? (
          <button
            type="button"
            onClick={handleRemovePhoto}
            disabled={disabled || imageBusy || photoBusy || videoBusy}
            className={TEXT_BUTTON}
          >
            Remove photo
          </button>
        ) : null}
        {photo ? (
          <span className="max-w-full truncate text-xs text-ink-soft/80">
            {photo.name}
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-ink-soft/80">
        JPG, PNG or WebP, up to 8 MB. Your photo is saved in this browser for
        this saved ad and only sent to the AutoAd server when you create a
        video. Large photos are resized here before upload.
      </p>

      {photoError ? (
        <div className="mt-4">
          <Notice tone="error" onDismiss={() => setPhotoError('')}>
            {photoError}
          </Notice>
        </div>
      ) : null}
      {storageNotice ? (
        <div className="mt-4">
          <Notice tone="warning" onDismiss={() => setStorageNotice('')}>
            {storageNotice}
          </Notice>
        </div>
      ) : null}

      {photo ? (
        <div className="ui-photo-card mt-4 flex items-center gap-3.5 rounded-2xl border border-ink/12 p-3">
          <img
            src={photo.previewUrl}
            alt="Uploaded product photo"
            className="ui-photo-thumb h-16 w-16 shrink-0 rounded-xl border border-ink/10 object-cover"
          />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">Your product photo</p>
            <p className="mt-0.5 truncate text-xs text-ink-soft">
              {photo.name}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <span className="ui-tag">
                {photo.optimized ? 'Resized for upload' : 'Original size'}
              </span>
              {photo.restored ? (
                <span className="ui-tag ui-tag-solid">
                  Restored from this browser
                </span>
              ) : null}
            </div>
          </div>
        </div>
      ) : restoringMedia ? (
        <div className="ui-dropzone mt-5 rounded-2xl px-5 py-9 text-center">
          <p className="flex items-center justify-center gap-2 text-sm text-ink-soft">
            <Spinner />
            Looking for a saved photo and video in this browser...
          </p>
        </div>
      ) : (
        <div className="ui-dropzone mt-5 rounded-2xl px-5 py-9 text-center">
          <div className="ui-dropzone-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
              <path
                d="M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-9Z"
                stroke="currentColor"
                strokeWidth="1.7"
              />
              <circle cx="9" cy="10" r="1.4" fill="currentColor" />
              <path
                d="m5 17 4.5-4.5 3 3 2.5-2.5L19 17"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <p className="text-sm leading-relaxed text-ink-soft">
            Choose a product photo to see image ad templates and video options.
          </p>
        </div>
      )}

      {photo ? (
        <div className="mt-6 grid gap-7 lg:grid-cols-2 lg:gap-8">
          <div>
            <h3 className="text-sm font-semibold text-ink">Image ad</h3>
            <p className="mt-1 text-sm leading-relaxed text-ink-soft">
              Pick a template, then download, share, or finalize it for a
              complete post. Sarvam supplies the headline, supporting line,
              closing line, palette and suggested layout.
            </p>
            {ad?.creativeDirection ? (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                <span className="ui-tag">Sarvam suggested {ad.creativeDirection.posterLayout}</span>
                <span className="ui-tag capitalize">{ad.creativeDirection.palette} palette</span>
              </div>
            ) : null}

            <div
              className="mt-3 grid gap-2"
              role="group"
              aria-label="Image ad templates"
            >
              {IMAGE_AD_TEMPLATES.map((template) => {
                const selected = template.id === templateId
                return (
                  <button
                    key={template.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setTemplateState((current) => ({
                        ...current,
                        id: template.id,
                      }))
                      setImageNotice(null)
                    }}
                    disabled={disabled || imageBusy}
                    className={`ui-template rounded-xl border p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-60 ${
                      selected ? 'is-selected' : 'border-ink/12 bg-white'
                    }`}
                  >
                    <span className="block text-sm font-semibold text-ink">
                      {template.name}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-ink-soft">
                      {template.description}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="ui-canvas-frame mx-auto mt-4 max-w-[380px]">
              <canvas
                ref={imageCanvasRef}
                width="1080"
                height="1080"
                aria-label="Image ad preview"
                className="block aspect-square w-full rounded-xl border border-ink/12 bg-paper-deep/60"
              />
              {!imageReady && !imageError ? (
                <p className="mt-2 flex items-center justify-center gap-2 text-xs text-ink-soft/80">
                  <Spinner />
                  Drawing preview...
                </p>
              ) : null}
            </div>

            {imageError ? (
              <div className="mt-3">
                <Notice tone="error">{imageError}</Notice>
              </div>
            ) : null}
            {imageNotice ? (
              <div className="mt-3">
                <Notice
                  tone={imageNotice.tone}
                  onDismiss={() => setImageNotice(null)}
                >
                  {imageNotice.message}
                  {imageNotice.url ? (
                    <>
                      {' '}
                      <a
                        href={imageNotice.url}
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

            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleDownloadImage}
                disabled={disabled || imageBusy || !imageReady}
                className={PRIMARY_BUTTON}
              >
                {imageBusy ? <Spinner /> : null}
                Download PNG
              </button>
              <button
                type="button"
                onClick={handleShareImage}
                disabled={disabled || imageBusy || !imageReady}
                className={SECONDARY_BUTTON}
              >
                Share image
              </button>
              <button
                type="button"
                onClick={handleFinalizeImage}
                disabled={disabled || imageBusy || !imageReady}
                className={SECONDARY_BUTTON}
              >
                Finalize image
              </button>
              <button
                type="button"
                onClick={handleOpenImageInCanva}
                disabled={disabled || imageBusy || !imageReady}
                className={SECONDARY_BUTTON}
                aria-label="Open in Canva"
                title={canvaButtonLabel}
              >
                {imageBusy ? <Spinner /> : null}
                {canvaButtonLabel}
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-ink-soft/80">
              {imageCanvaHelp}
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-ink">Video ad</h3>
            <p className="mt-1 text-sm leading-relaxed text-ink-soft">
              Creates a fast-paced vertical 9:16 MP4 from your photo with
              multiple on-screen beats from the Sarvam creative direction,
              alternating zooms, and your selected voiceover as the audio
              track.
            </p>

            {voiceoverBlob ? (
              <label className="mt-3 flex items-start gap-2.5 rounded-xl border border-ink/12 bg-paper-light/70 p-3 text-sm text-ink-soft">
                <input
                  type="checkbox"
                  checked={includeVoiceover}
                  onChange={handleAudioChoiceChange}
                  disabled={disabled || videoBusy}
                  className="mt-0.5 h-4 w-4 accent-ink"
                />
                <span>
                  Include the voiceover audio in the video.
                  <span className="mt-0.5 block text-xs text-ink-soft/80">
                    The video uses the voiceover length, from 5 to 20 seconds.
                  </span>
                </span>
              </label>
            ) : (
              <p className="mt-3 rounded-xl border border-ink/12 bg-paper-light/70 p-3 text-sm leading-relaxed text-ink-soft">
                Create the voiceover above to add audio. You can still create a
                silent video now.
              </p>
            )}

            {video.status === 'ready' && video.url ? (
              <div className="mt-4">
                <div className="ui-video-frame mx-auto mt-4 w-fit max-w-full">
                  <video
                    controls
                    playsInline
                    preload="metadata"
                    src={video.url}
                    aria-label="Generated video ad preview"
                    className="mx-auto block max-h-[420px] w-auto max-w-full rounded-xl bg-black"
                  />
                </div>
                {video.restored ? (
                  <p className="mt-2 text-center text-xs text-ink-soft/80">
                    Video restored from this browser for this saved ad.
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleDownloadVideo}
                    disabled={disabled || videoBusy}
                    className={PRIMARY_BUTTON}
                  >
                    Download MP4
                  </button>
                  <button
                    type="button"
                    onClick={handleShareVideo}
                    disabled={disabled || videoBusy}
                    className={SECONDARY_BUTTON}
                  >
                    Share video
                  </button>
                  <button
                    type="button"
                    onClick={handleFinalizeVideo}
                    disabled={disabled || videoBusy}
                    className={SECONDARY_BUTTON}
                  >
                    Finalize video
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenVideoInCanva}
                    disabled={disabled || videoBusy}
                    className={SECONDARY_BUTTON}
                    aria-label="Open in Canva"
                    title={canvaButtonLabel}
                  >
                    {videoBusy ? <Spinner /> : null}
                    {canvaButtonLabel}
                  </button>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-ink-soft/80">
                  {videoCanvaHelp}
                </p>
              </div>
            ) : (
              <div className="mt-4">
                <div className="ui-video-placeholder mx-auto flex aspect-[9/16] max-h-[320px] w-full max-w-[190px] flex-col items-center justify-center rounded-2xl border border-dashed border-ink/20 px-4 text-center">
                  <span
                    aria-hidden="true"
                    className="grid h-11 w-11 place-items-center rounded-full bg-cobalt text-white"
                  >
                    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
                      <path
                        d="M9 7.5v9l7.5-4.5L9 7.5Z"
                        fill="currentColor"
                      />
                    </svg>
                  </span>
                  <p className="mt-3 text-xs leading-relaxed text-ink-soft">
                    {videoBusy
                      ? 'Creating your 9:16 video...'
                      : 'Your 9:16 video preview will appear here.'}
                  </p>
                  <p className="mt-1 font-mono text-[10px] tracking-wide text-ink-soft/70">
                    720 x 1280 MP4
                  </p>
                </div>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleCreateVideo}
                    disabled={disabled || videoBusy || photoBusy}
                    className={PRIMARY_BUTTON}
                  >
                    {videoBusy ? (
                      <>
                        <Spinner />
                        Creating video...
                      </>
                    ) : video.status === 'error' ? (
                      'Try video again'
                    ) : (
                      'Create video ad'
                    )}
                  </button>
                </div>
              </div>
            )}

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
          </div>

          <section
            id="complete-post"
            aria-labelledby="complete-post-heading"
            className="ui-post-panel mt-2 scroll-mt-24 rounded-2xl border border-ink/12 p-5 lg:col-span-2 sm:p-6"
          >
            <p className="ui-kicker">Complete post</p>
            <h3
              id="complete-post-heading"
              className="mt-2 text-base font-semibold text-ink"
            >
              Finalize an image or video, then post it
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-ink-soft">
              Finalize the current image or video, add your social handles
              here, and share a complete post with media, caption and handles
              together.
            </p>

            {finalizedPost ? (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="ui-tag ui-tag-solid">
                  Finalized{' '}
                  {finalizedPost.format === 'video' ? 'video' : 'image'}
                </span>
                {finalizedTemplate ? (
                  <span className="ui-tag">{finalizedTemplate.name}</span>
                ) : null}
                {finalizedTemplateChanged ? (
                  <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
                    Template changed. Finalize the image again to update it.
                  </span>
                ) : null}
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
                      aria-label="Finalized video post preview"
                      className="mx-auto block max-h-[360px] w-auto max-w-full rounded-xl bg-black"
                    />
                  ) : finalizedPost?.format === 'image' && finalImageUrl ? (
                    <img
                      src={finalImageUrl}
                      alt="Finalized image ad for this post"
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
                    Download {finalizedPost.format === 'video' ? 'video' : 'image'}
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
                  <span className="text-xs text-ink-soft/60">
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
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">
                    Saved in this browser for this project and added under
                    your caption.
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {HANDLE_FIELDS.map((field) => (
                      <div key={field.key}>
                        <label
                          htmlFor={`post-handle-${field.key}`}
                          className="block text-xs font-medium text-ink-soft"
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
                  <p className="text-xs font-semibold tracking-wide text-ink-soft uppercase">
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
                    Instagram
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenPlatform('whatsapp')}
                    disabled={disabled || postBusy}
                    className={SECONDARY_BUTTON}
                  >
                    WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenPlatform('x')}
                    disabled={disabled || postBusy}
                    className={SECONDARY_BUTTON}
                  >
                    X
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenPlatform('facebook')}
                    disabled={disabled || postBusy}
                    className={SECONDARY_BUTTON}
                  >
                    Facebook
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
                <p className="mt-2 text-xs leading-relaxed text-ink-soft/80">
                  Post on socials shares the actual finalized image or video
                  file through your device share sheet when the browser
                  supports file sharing. Other platform buttons download the
                  real PNG or MP4 and copy the complete caption with your
                  handles before opening the platform; direct unattended
                  posting needs each platform API credentials and a
                  public media URL.
                </p>
              </div>
            </div>
          </section>
        </div>
      ) : null}
    </section>
  )
}

export default AdMediaStudio
