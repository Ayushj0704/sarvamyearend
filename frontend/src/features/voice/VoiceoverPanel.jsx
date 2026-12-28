import { useEffect, useRef, useState } from 'react'
import Notice from '../../components/Notice.jsx'
import Spinner from '../../components/Spinner.jsx'
import { ApiError } from '../../lib/api.js'
import { shareOrDownload } from '../../lib/share.js'
import { requestVoiceover } from '../ads/api.js'
import { getLanguageLabel, supportsVoiceover } from '../projects/model.js'

const PRIMARY_BUTTON =
  'ui-primary inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 py-3 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-60'

const SECONDARY_BUTTON =
  'ui-secondary inline-flex min-h-12 items-center justify-center rounded-full border border-ink/15 bg-white px-5 py-3 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-50'

function VoiceoverPanel({
  script,
  language,
  disabled = false,
  initialBlob = null,
  onAudioChange,
}) {
  const [voiceover, setVoiceover] = useState({
    status: 'idle',
    url: '',
    blob: null,
    error: '',
  })
  const [shareNotice, setShareNotice] = useState(null)
  const mountedRef = useRef(true)
  const controllerRef = useRef(null)
  const urlRef = useRef('')
  const onAudioChangeRef = useRef(onAudioChange)
  const initialBlobRef = useRef(initialBlob)
  const scriptKey = `${language}\u0000${script}`
  const previousScriptKeyRef = useRef(scriptKey)
  const isVoiceoverLoading = voiceover.status === 'loading'

  useEffect(() => {
    onAudioChangeRef.current = onAudioChange
  }, [onAudioChange])

  function releaseUrl() {
    if (urlRef.current) {
      if (typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(urlRef.current)
      }
      urlRef.current = ''
    }
  }

  function resetVoiceover() {
    releaseUrl()
    setVoiceover({ status: 'idle', url: '', blob: null, error: '' })
    setShareNotice(null)
    onAudioChangeRef.current?.(null)
  }

  useEffect(() => {
    mountedRef.current = true
    const restored = initialBlobRef.current
    if (restored && !urlRef.current) {
      if (typeof URL.createObjectURL !== 'function') {
        setVoiceover({
          status: 'error',
          url: '',
          blob: null,
          error: 'Audio playback is not supported in this browser.',
        })
      } else {
        try {
          const url = URL.createObjectURL(restored)
          urlRef.current = url
          setVoiceover({ status: 'ready', url, blob: restored, error: '' })
        } catch {
          setVoiceover({
            status: 'idle',
            url: '',
            blob: null,
            error: '',
          })
        }
      }
    }
    return () => {
      mountedRef.current = false
      controllerRef.current?.abort()
      releaseUrl()
    }
  }, [])

  useEffect(() => {
    if (previousScriptKeyRef.current === scriptKey) return
    previousScriptKeyRef.current = scriptKey
    controllerRef.current?.abort()
    controllerRef.current = null
    resetVoiceover()
  }, [scriptKey])

  async function handleCreateVoiceover() {
    if (!script || isVoiceoverLoading || disabled) return

    releaseUrl()
    setShareNotice(null)
    onAudioChangeRef.current?.(null)
    setVoiceover({ status: 'loading', url: '', blob: null, error: '' })
    const controller = new AbortController()
    controllerRef.current = controller

    try {
      const blob = await requestVoiceover({
        script,
        language,
        signal: controller.signal,
      })
      if (!mountedRef.current || controller.signal.aborted) return
      if (typeof URL.createObjectURL !== 'function') {
        setVoiceover({
          status: 'error',
          url: '',
          blob: null,
          error: 'Audio playback is not supported in this browser.',
        })
        return
      }
      const url = URL.createObjectURL(blob)
      urlRef.current = url
      setVoiceover({ status: 'ready', url, blob, error: '' })
      onAudioChangeRef.current?.(blob)
    } catch (caught) {
      if (!mountedRef.current || caught?.name === 'AbortError') return
      setVoiceover({
        status: 'error',
        url: '',
        blob: null,
        error:
          caught instanceof ApiError
            ? caught.message
            : 'Could not create the voiceover right now. Please try again.',
      })
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null
    }
  }

  async function handleShareVoiceover() {
    if (!voiceover.blob) return
    setShareNotice(null)
    const result = await shareOrDownload(voiceover.blob, {
      filename: 'autoad-voiceover.wav',
      title: 'AutoAd voiceover',
      text: `Voiceover in ${getLanguageLabel(language)}`,
    })
    if (result.status === 'shared') {
      setShareNotice({ tone: 'info', message: 'Voiceover shared.' })
    } else if (result.status === 'downloaded') {
      setShareNotice({ tone: 'info', message: result.message })
    } else if (result.status === 'error') {
      setShareNotice({ tone: 'error', message: result.message })
    }
  }

  return (
    <section
      id="voiceover"
      className="ui-card ui-card-accent mt-4 scroll-mt-24 rounded-2xl border border-ink/12 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="ui-kicker">Voiceover studio</h2>
        <span className="ui-voice-studio-badge">Sarvam Bulbul</span>
      </div>
      <p className="mt-2 text-base leading-relaxed text-ink-soft">
        {supportsVoiceover(language)
          ? `Create the spoken version in ${getLanguageLabel(language)}. This audio is used as the soundtrack of your motion video.`
          : `${getLanguageLabel(language)} is supported for ad text and recorded voice input. Generated voiceover audio is not available yet.`}
      </p>

      {!supportsVoiceover(language) ? (
        <div className="mt-4">
          <Notice tone="info">
            Voiceover audio is not available for Maithili yet. Sarvam Bulbul currently supports 11 languages, while Maithili ad text and recorded voice input are still available. You can still create a silent motion video.
          </Notice>
        </div>
      ) : voiceover.status === 'ready' && voiceover.url ? (
        <div className="mt-4 space-y-3">
          <div className="ui-audio">
            <audio
              controls
              src={voiceover.url}
              aria-label="Generated voiceover"
              className="w-full"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <a
              href={voiceover.url}
              download="autoad-voiceover.wav"
              className={SECONDARY_BUTTON}
            >
              Download WAV
            </a>
            <button
              type="button"
              onClick={handleShareVoiceover}
              className={SECONDARY_BUTTON}
            >
              Share WAV
            </button>
          </div>
          {shareNotice ? (
            <Notice
              tone={shareNotice.tone}
              onDismiss={() => setShareNotice(null)}
            >
              {shareNotice.message}
            </Notice>
          ) : null}
        </div>
      ) : (
        <div className="mt-4">
          <button
            type="button"
            onClick={handleCreateVoiceover}
            disabled={disabled || isVoiceoverLoading || !script}
            className={PRIMARY_BUTTON}
          >
            {isVoiceoverLoading ? (
              <>
                <Spinner />
                Creating voiceover…
              </>
            ) : voiceover.status === 'error' ? (
              'Try voiceover again'
            ) : (
              'Create voiceover'
            )}
          </button>
        </div>
      )}

      {voiceover.status === 'error' ? (
        <div className="mt-4">
          <Notice tone="error">
            {voiceover.error ||
              'Could not create the voiceover. Please try again.'}
          </Notice>
        </div>
      ) : null}
    </section>
  )
}

export default VoiceoverPanel
