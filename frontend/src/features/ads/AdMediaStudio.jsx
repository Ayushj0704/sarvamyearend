import { useEffect, useRef, useState } from 'react'
import Notice from '../../components/Notice.jsx'
import Spinner from '../../components/Spinner.jsx'
import { ApiError } from '../../lib/api.js'
import { downloadBlob, shareOrDownload } from '../../lib/share.js'
import { requestVideoAd } from './api.js'
import {
  IMAGE_AD_TEMPLATES,
  canvasToBlob,
  drawImageAd,
  drawVideoOverlay,
  imageAdFilename,
  validatePhotoFile,
  videoAdFilename,
  waitForFonts,
} from './media.js'

const PRIMARY_BUTTON =
  'ui-primary inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-50'

const SECONDARY_BUTTON =
  'ui-secondary inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-ink/15 bg-white px-5 py-2.5 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-50'

const TEXT_BUTTON =
  'ui-quiet-link rounded-lg text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-50'

function AdMediaStudio({ ad, profile, voiceoverBlob, disabled = false }) {
  const [photo, setPhoto] = useState(null)
  const [photoError, setPhotoError] = useState('')
  const [templateId, setTemplateId] = useState(IMAGE_AD_TEMPLATES[0].id)
  const [imageReady, setImageReady] = useState(false)
  const [imageError, setImageError] = useState('')
  const [imageBusy, setImageBusy] = useState(false)
  const [imageNotice, setImageNotice] = useState(null)
  const [audioChoice, setAudioChoice] = useState({ blob: null, include: false })
  const includeVoiceover = voiceoverBlob
    ? audioChoice.blob === voiceoverBlob
      ? audioChoice.include
      : true
    : false
  const [video, setVideo] = useState({
    status: 'idle',
    url: '',
    blob: null,
    error: '',
  })
  const [videoBusy, setVideoBusy] = useState(false)
  const [videoNotice, setVideoNotice] = useState(null)

  const mountedRef = useRef(true)
  const fileInputRef = useRef(null)
  const imageCanvasRef = useRef(null)
  const photoUrlRef = useRef('')
  const videoUrlRef = useRef('')
  const photoLoadTokenRef = useRef(0)
  const videoAbortRef = useRef(null)

  const imageFilename = imageAdFilename(ad, templateId)
  const videoFilename = videoAdFilename(ad)

  function releasePhotoUrl() {
    if (photoUrlRef.current) {
      if (typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(photoUrlRef.current)
      }
      photoUrlRef.current = ''
    }
  }

  function releaseVideoUrl() {
    if (videoUrlRef.current) {
      if (typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(videoUrlRef.current)
      }
      videoUrlRef.current = ''
    }
  }

  function clearVideoState() {
    releaseVideoUrl()
    setVideo({ status: 'idle', url: '', blob: null, error: '' })
  }

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      photoLoadTokenRef.current += 1
      videoAbortRef.current?.abort()
      releasePhotoUrl()
      releaseVideoUrl()
    }
  }, [])

  // A generated video belongs to one photo, one saved ad version and one audio choice.
  useEffect(() => {
    videoAbortRef.current?.abort()
    videoAbortRef.current = null
    if (mountedRef.current) {
      setVideoBusy(false)
      setVideoNotice(null)
      clearVideoState()
    }
  }, [photo, ad?.updatedAt, includeVoiceover, voiceoverBlob])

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

  function handlePhotoChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    setPhotoError('')
    setImageNotice(null)
    setVideoNotice(null)
    if (!file || disabled) return

    const validationError = validatePhotoFile(file)
    if (validationError) {
      setPhotoError(validationError)
      return
    }

    const token = photoLoadTokenRef.current + 1
    photoLoadTokenRef.current = token
    const url = URL.createObjectURL(file)
    const nextImage = new Image()
    nextImage.onload = () => {
      if (!mountedRef.current || photoLoadTokenRef.current !== token) {
        URL.revokeObjectURL(url)
        return
      }
      if (!nextImage.naturalWidth || !nextImage.naturalHeight) {
        URL.revokeObjectURL(url)
        setPhotoError('Could not read that photo. Choose another JPG, PNG or WebP image.')
        return
      }
      releasePhotoUrl()
      photoUrlRef.current = url
      setPhoto({ file, image: nextImage })
    }
    nextImage.onerror = () => {
      URL.revokeObjectURL(url)
      if (!mountedRef.current || photoLoadTokenRef.current !== token) return
      setPhotoError('Could not read that photo. Choose another JPG, PNG or WebP image.')
    }
    nextImage.src = url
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

  async function drawOverlayBlob() {
    const canvas = document.createElement('canvas')
    drawVideoOverlay(canvas, {
      ad,
      profile,
      language: ad?.language,
    })
    return canvasToBlob(canvas, 'image/png')
  }

  async function handleCreateVideo() {
    if (disabled || videoBusy || !photo?.file) return
    setVideoBusy(true)
    setVideoNotice(null)
    clearVideoState()
    const controller = new AbortController()
    videoAbortRef.current = controller

    try {
      await waitForFonts()
      const overlayBlob = await drawOverlayBlob()
      const audioBlob =
        includeVoiceover && voiceoverBlob ? voiceoverBlob : undefined
      const blob = await requestVideoAd({
        photo: photo.file,
        overlayBlob,
        audioBlob,
        signal: controller.signal,
      })
      if (!mountedRef.current || controller.signal.aborted) return
      const url = URL.createObjectURL(blob)
      releaseVideoUrl()
      videoUrlRef.current = url
      setVideo({ status: 'ready', url, blob, error: '' })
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

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <input
          ref={fileInputRef}
          id="product-photo-input"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handlePhotoChange}
          disabled={disabled}
          className="sr-only"
        />
        <button
          type="button"
          onClick={handleChoosePhotoClick}
          disabled={disabled || imageBusy}
          className={SECONDARY_BUTTON}
        >
          {photo ? 'Change photo' : 'Choose photo'}
        </button>
        {photo ? (
          <button
            type="button"
            onClick={handleRemovePhoto}
            disabled={disabled || imageBusy || videoBusy}
            className={TEXT_BUTTON}
          >
            Remove photo
          </button>
        ) : null}
        {photo ? (
          <span className="max-w-full truncate text-xs text-ink-soft/80">
            {photo.file.name}
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-ink-soft/80">
        JPG, PNG or WebP, up to 8 MB. The photo stays in this browser tab and is
        only sent to your AutoAd server when you create a video.
      </p>

      {photoError ? (
        <div className="mt-4">
          <Notice tone="error">{photoError}</Notice>
        </div>
      ) : null}

      {!photo ? (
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
      ) : (
        <div className="mt-6 grid gap-7 lg:grid-cols-2 lg:gap-8">
          <div>
            <h3 className="text-sm font-semibold text-ink">Image ad</h3>
            <p className="mt-1 text-sm leading-relaxed text-ink-soft">
              Pick a template, then download or share a square PNG.
            </p>

            <div className="mt-3 grid gap-2" role="group" aria-label="Image ad templates">
              {IMAGE_AD_TEMPLATES.map((template) => {
                const selected = template.id === templateId
                return (
                  <button
                    key={template.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setTemplateId(template.id)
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
                  Drawing preview…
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
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-ink">Video ad</h3>
            <p className="mt-1 text-sm leading-relaxed text-ink-soft">
              Creates a vertical 9:16 MP4 from your photo with a slow zoom and
              your ad text.
            </p>

            {voiceoverBlob ? (
              <label className="mt-3 flex items-start gap-2.5 rounded-xl border border-ink/12 bg-paper-light/70 p-3 text-sm text-ink-soft">
                <input
                  type="checkbox"
                  checked={includeVoiceover}
                  onChange={(event) =>
                    setAudioChoice({
                      blob: voiceoverBlob,
                      include: event.target.checked,
                    })
                  }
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
                    src={video.url}
                    aria-label="Generated video ad preview"
                    className="mx-auto block max-h-[420px] w-auto max-w-full rounded-xl bg-black"
                  />
                </div>
                <div className="mt-3 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleDownloadVideo}
                    className={PRIMARY_BUTTON}
                  >
                    Download MP4
                  </button>
                  <button
                    type="button"
                    onClick={handleShareVideo}
                    className={SECONDARY_BUTTON}
                  >
                    Share video
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={handleCreateVideo}
                  disabled={disabled || videoBusy}
                  className={PRIMARY_BUTTON}
                >
                  {videoBusy ? (
                    <>
                      <Spinner />
                      Creating video…
                    </>
                  ) : video.status === 'error' ? (
                    'Try video again'
                  ) : (
                    'Create video ad'
                  )}
                </button>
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
                </Notice>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </section>
  )
}

export default AdMediaStudio
