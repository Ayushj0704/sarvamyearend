import { useEffect, useRef, useState } from 'react'
import AudioPlayer from './components/AudioPlayer.jsx'
import CopyButton from './components/CopyButton.jsx'
import {
  AlertIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  AudioLinesIcon,
  BrandMark,
  ChatIcon,
  CheckCheckIcon,
  CheckIcon,
  DownloadIcon,
  InstagramIcon,
  MicIcon,
  PlayIcon,
  ShieldCheckIcon,
  SparklesIcon,
  Spinner,
  UploadIcon,
  XIcon,
} from './components/Icons.jsx'
import {
  MAX_AUDIO_BYTES,
  MAX_RECORD_SECONDS,
  RECORD_MIME_TYPES,
  extensionForMimeType,
  formatClock,
  readAudioDuration,
} from './lib/audio.js'

const MAX_DESCRIPTION_CHARS = 2000
const WAVE_BARS = [14, 26, 18, 34, 22, 30, 16, 24]

const SAMPLES = {
  en: {
    label: 'Home baker',
    text: "I run a home bakery from my kitchen in Pune. I make chocolate truffle cakes and red velvet cupcakes to order. Orders need one day's notice.",
  },
  hi: {
    label: 'होम बेकर',
    text: 'मैं पुणे में अपने घर से बेकरी चलाती हूँ। मैं ऑर्डर पर चॉकलेट ट्रफल केक और रेड वेलवेट कपकेक बनाती हूँ। ऑर्डर के लिए एक दिन पहले बताना ज़रूरी है।',
  },
}

const HERO_BENEFITS = [
  'No made-up prices or claims',
  'Edit every word',
  'Voiceover included',
]

function ErrorBanner({ children, className = '' }) {
  return (
    <div
      role="alert"
      className={`flex items-start gap-2.5 rounded-2xl border border-[#F3C5C0] bg-[#FFF3F1] px-4 py-3 text-sm font-medium leading-relaxed text-[#8F1D16] ${className}`}
    >
      <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </div>
  )
}

function NoticeBanner({ children, className = '' }) {
  return (
    <div
      role="status"
      className={`flex items-start gap-2.5 rounded-2xl border border-[#BDE3C9] bg-[#EEF9F1] px-4 py-3 text-sm font-medium leading-relaxed text-[#0B6B3A] ${className}`}
    >
      <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-[#1FA855] text-white">
        <CheckIcon className="h-2.5 w-2.5" />
      </span>
      <span>{children}</span>
    </div>
  )
}

function ProgressSteps({ currentStep, voiceoverComplete }) {
  const steps = ['Describe', 'Ad copy', 'Voiceover']
  return (
    <ol
      aria-label="Ad creation progress"
      className="flex w-full items-center gap-1 rounded-2xl border border-line bg-paper/85 p-1.5 shadow-sm backdrop-blur sm:w-auto"
    >
      {steps.map((label, index) => {
        const number = index + 1
        const isDone = number < currentStep || (number === 3 && voiceoverComplete)
        const isActive = number === currentStep && !(number === 3 && voiceoverComplete)
        return (
          <li key={label} className="flex flex-1 items-center sm:flex-none">
            <span
              aria-current={isActive ? 'step' : undefined}
              className={`flex w-full items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-[11px] font-bold transition sm:px-3 sm:text-xs ${
                isActive
                  ? 'bg-ink text-cream shadow-sm'
                  : isDone
                    ? 'bg-[#EAF7EE] text-[#0B6B3A]'
                    : 'text-ink/55'
              }`}
            >
              <span
                className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full text-[10px] ${
                  isActive
                    ? 'bg-saffron text-white'
                    : isDone
                      ? 'bg-[#1FA855] text-white'
                      : 'bg-ink/10 text-ink/60'
                }`}
              >
                {isDone ? <CheckIcon className="h-2.5 w-2.5" /> : number}
              </span>
              {label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function HeroPreview() {
  return (
    <div className="relative mx-auto hidden h-[410px] w-full max-w-[510px] lg:block" aria-hidden="true">
      <div className="absolute right-8 top-2 h-44 w-44 rounded-full border-[22px] border-marigold/25" />
      <div className="absolute bottom-6 right-16 h-24 w-24 rounded-full bg-saffron/15 blur-xl" />

      {/* Mini Instagram post */}
      <div className="absolute left-0 top-2 w-[330px] -rotate-[4deg] rounded-[26px] border border-[#F0E1D7] bg-white p-5 shadow-[0_28px_55px_-26px_rgba(64,35,14,0.45)]">
        <div className="flex items-center gap-2.5">
          <span className="h-9 w-9 rounded-full bg-[linear-gradient(45deg,#FEDA75,#FA7E1E_30%,#D62976_62%,#962FBF)] p-[2px]">
            <span className="grid h-full w-full place-items-center rounded-full bg-white text-[10px] font-extrabold text-[#C13584]">
              SB
            </span>
          </span>
          <div>
            <p className="text-xs font-extrabold text-ink">your_bakery</p>
            <p className="text-[10px] text-ink/50">Pune · Ready to post</p>
          </div>
          <span className="ml-auto tracking-[0.15em] text-ink/30">•••</span>
        </div>
        <div className="relative mt-4 flex h-36 items-center justify-center overflow-hidden rounded-2xl bg-[#FFF0E0] px-6">
          <div className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-saffron/25" />
          <div className="absolute -bottom-10 -left-6 h-28 w-28 rounded-full bg-marigold/30" />
          <p className="relative text-center font-display text-[22px] font-extrabold leading-[1.08] tracking-tight text-ink/80">
            Chocolate truffle cake, baked to order.
          </p>
        </div>
        <p className="mt-3.5 text-[12.5px] leading-relaxed text-ink/80">
          <span className="font-bold">your_bakery</span> Fresh from my kitchen — chocolate
          truffle cake, baked to order in Pune.{' '}
          <span className="font-medium text-[#3B6FB6]">#HomeBakery #PuneEats #Cake</span>
        </p>
      </div>

      {/* WhatsApp-style bubble */}
      <div className="absolute bottom-12 right-0 w-[268px] rotate-[3deg] rounded-[22px] rounded-tr-md border border-[#CFE9D8] bg-[#D9FDD3] p-4 shadow-[0_24px_45px_-24px_rgba(20,75,45,0.5)]">
        <p className="text-[13px] font-medium leading-relaxed text-[#102A1B]">
          Hi! Fresh chocolate truffle cake is available to order. Message me to book yours.
        </p>
        <p className="mt-1.5 flex items-center justify-end gap-1 text-[10px] font-semibold text-[#3B6E55]/75">
          12:04 PM <CheckCheckIcon className="h-3.5 w-3.5" />
        </p>
      </div>

      {/* Voiceover pill */}
      <div className="absolute bottom-1 left-8 flex -rotate-2 items-center gap-3 rounded-2xl bg-forest px-4 py-3 text-cream shadow-[0_24px_40px_-20px_rgba(21,37,30,0.8)]">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-saffron text-white">
          <PlayIcon className="h-4 w-4 translate-x-[1px]" />
        </span>
        <span className="flex h-7 items-center gap-[3px]">
          {[10, 19, 13, 23, 15, 9, 17].map((height, index) => (
            <span
              key={index}
              className="w-1 rounded-full bg-marigold/85"
              style={{ height: `${height}px` }}
            />
          ))}
        </span>
        <span className="text-xs font-bold tabular-nums text-cream/80">0:11</span>
      </div>
    </div>
  )
}

function App() {
  const [description, setDescription] = useState('')
  const [language, setLanguage] = useState('en')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [resultLanguage, setResultLanguage] = useState('en')

  const [recording, setRecording] = useState(false)
  const [starting, setStarting] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [pendingAudio, setPendingAudio] = useState(null)
  const [transcribing, setTranscribing] = useState(false)
  const [voiceError, setVoiceError] = useState('')
  const [voiceNotice, setVoiceNotice] = useState('')
  const [voiceoverUrl, setVoiceoverUrl] = useState('')
  const [voiceoverLoading, setVoiceoverLoading] = useState(false)
  const [voiceoverError, setVoiceoverError] = useState('')

  const mediaRecorderRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])
  const timerRef = useRef(null)
  const autoStopRef = useRef(null)
  const pendingUrlRef = useRef(null)
  const voiceoverUrlRef = useRef(null)
  const voiceoverSeqRef = useRef(0)
  const fileInputRef = useRef(null)
  const resultsRef = useRef(null)
  const shouldScrollToResultsRef = useRef(false)

  const inputLocked = loading || starting || recording || transcribing

  useEffect(() => {
    if (!result || !shouldScrollToResultsRef.current) return
    shouldScrollToResultsRef.current = false
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    resultsRef.current?.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'start',
    })
  }, [result])

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      if (autoStopRef.current) clearTimeout(autoStopRef.current)
      const recorder = mediaRecorderRef.current
      if (recorder && recorder.state !== 'inactive') {
        recorder.onstop = null
        recorder.ondataavailable = null
        recorder.onerror = null
        recorder.stop()
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
        streamRef.current = null
      }
      if (pendingUrlRef.current) URL.revokeObjectURL(pendingUrlRef.current)
      if (voiceoverUrlRef.current) URL.revokeObjectURL(voiceoverUrlRef.current)
    }
  }, [])

  function replacePendingAudio(next) {
    if (pendingUrlRef.current) URL.revokeObjectURL(pendingUrlRef.current)
    pendingUrlRef.current = next?.url ?? null
    setPendingAudio(next)
  }

  function invalidateVoiceover() {
    voiceoverSeqRef.current += 1
    if (voiceoverUrlRef.current) {
      URL.revokeObjectURL(voiceoverUrlRef.current)
      voiceoverUrlRef.current = null
    }
    setVoiceoverUrl('')
    setVoiceoverError('')
    setVoiceoverLoading(false)
  }

  function clearRecordingTimers() {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (autoStopRef.current) {
      clearTimeout(autoStopRef.current)
      autoStopRef.current = null
    }
  }

  function stopStreamTracks() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }

  async function startRecording() {
    if (inputLocked) return
    setVoiceError('')
    setVoiceNotice('')

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError(
        'Voice recording is not available in this browser or connection. On a phone, open the app over HTTPS, or upload an audio file or type below.',
      )
      return
    }

    setStarting(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const mimeType = RECORD_MIME_TYPES.find(
        (type) =>
          typeof MediaRecorder.isTypeSupported === 'function' &&
          MediaRecorder.isTypeSupported(type),
      )
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream)
      mediaRecorderRef.current = recorder
      chunksRef.current = []
      replacePendingAudio(null)

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data)
      }
      recorder.onerror = () => {
        clearRecordingTimers()
        stopStreamTracks()
        setRecording(false)
        setVoiceError('Recording failed. Please try again or upload an audio file.')
      }
      recorder.onstop = () => {
        clearRecordingTimers()
        stopStreamTracks()
        setRecording(false)
        setElapsedSeconds(0)
        // Sarvam accepts bare MIME types such as "audio/webm", not "audio/webm;codecs=opus".
        const rawType = recorder.mimeType || mimeType || 'audio/webm'
        const type = rawType.split(';')[0].trim() || 'audio/webm'
        const blob = new Blob(chunksRef.current, { type })
        chunksRef.current = []
        if (blob.size === 0) {
          setVoiceError('The recording was empty. Please record again.')
          return
        }
        const name = `recording.${extensionForMimeType(type)}`
        replacePendingAudio({
          blob,
          url: URL.createObjectURL(blob),
          name,
          duration: null,
          source: 'recording',
        })
      }

      recorder.start()
      setRecording(true)
      setElapsedSeconds(0)
      const startedAt = Date.now()
      timerRef.current = setInterval(() => {
        setElapsedSeconds(Math.min(MAX_RECORD_SECONDS, (Date.now() - startedAt) / 1000))
      }, 200)
      autoStopRef.current = setTimeout(() => {
        const activeRecorder = mediaRecorderRef.current
        if (activeRecorder && activeRecorder.state !== 'inactive') {
          activeRecorder.stop()
        }
      }, MAX_RECORD_SECONDS * 1000)
    } catch (err) {
      stopStreamTracks()
      if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') {
        setVoiceError(
          'Microphone permission was denied. Allow microphone access in your browser and try again.',
        )
      } else if (err?.name === 'NotFoundError') {
        setVoiceError('No microphone was found. Upload an audio file or type below instead.')
      } else {
        setVoiceError('Could not start recording. Check your microphone and try again.')
      }
    } finally {
      setStarting(false)
    }
  }

  function stopRecording() {
    const recorder = mediaRecorderRef.current
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop()
    }
  }

  async function handleAudioUpload(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setVoiceError('')
    setVoiceNotice('')
    if (file.size > MAX_AUDIO_BYTES) {
      setVoiceError('Audio file is too large. Please choose a clip of 30 seconds or less.')
      return
    }

    let duration
    try {
      duration = await readAudioDuration(file)
    } catch {
      setVoiceError('Could not read this audio file. Try WAV, MP3, M4A, OGG, or WebM.')
      return
    }
    if (!Number.isFinite(duration) || duration <= 0) {
      setVoiceError('Could not read the length of this audio file. Try WAV, MP3, M4A, OGG, or WebM.')
      return
    }
    if (duration > MAX_RECORD_SECONDS + 0.1) {
      setVoiceError(
        `This audio is about ${Math.ceil(duration)} seconds long. Please choose a clip of 30 seconds or less.`,
      )
      return
    }

    replacePendingAudio({
      blob: file,
      url: URL.createObjectURL(file),
      name: file.name || 'audio',
      duration,
      source: 'upload',
    })
  }

  async function handleTranscribe() {
    if (!pendingAudio || transcribing) return
    setTranscribing(true)
    setVoiceError('')
    setVoiceNotice('')

    try {
      const formData = new FormData()
      formData.append('file', pendingAudio.blob, pendingAudio.name || 'audio.webm')
      const response = await fetch('/api/transcribe', { method: 'POST', body: formData })
      let data = null
      try {
        data = await response.json()
      } catch {
        data = null
      }
      if (!response.ok) {
        const message =
          data && typeof data.detail === 'string'
            ? data.detail
            : 'Could not transcribe the audio. Make sure the backend is running and try again.'
        throw new Error(message)
      }
      const transcript = typeof data?.transcript === 'string' ? data.transcript.trim() : ''
      if (!transcript) {
        throw new Error('No speech was detected in the audio. Try again or type below.')
      }
      setDescription(transcript)
      setResult(null)
      invalidateVoiceover()
      setVoiceNotice('Transcript added below. Check and edit it before generating ad copy.')
    } catch (err) {
      const message =
        err instanceof TypeError
          ? 'Could not reach the server. Check that the backend is running and try again.'
          : err.message || 'Could not transcribe the audio. Please try again.'
      setVoiceError(message)
    } finally {
      setTranscribing(false)
    }
  }

  function applySample() {
    if (inputLocked || voiceoverLoading) return
    setDescription(SAMPLES[language].text)
    setError('')
    setVoiceError('')
    setVoiceNotice('')
    setResult(null)
    invalidateVoiceover()
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (inputLocked || voiceoverLoading) return
    const trimmed = description.trim()
    if (!trimmed) {
      setError('Please describe your product or business first.')
      return
    }

    const requestedLanguage = language
    setLoading(true)
    setError('')
    setResult(null)
    setVoiceNotice('')
    setResultLanguage(requestedLanguage)
    invalidateVoiceover()

    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed, language: requestedLanguage }),
      })

      let data = null
      try {
        data = await response.json()
      } catch {
        data = null
      }

      if (!response.ok) {
        const message =
          data && typeof data.detail === 'string'
            ? data.detail
            : 'Something went wrong. Make sure the backend is running and try again.'
        throw new Error(message)
      }

      if (
        !data ||
        typeof data.instagram_caption !== 'string' ||
        typeof data.whatsapp_message !== 'string' ||
        typeof data.voiceover_script !== 'string'
      ) {
        throw new Error('The server returned an unexpected response. Please try again.')
      }

      shouldScrollToResultsRef.current = true
      setResult(data)
    } catch (err) {
      shouldScrollToResultsRef.current = false
      const message =
        err instanceof TypeError
          ? 'Could not reach the server. Check that the backend is running and try again.'
          : err.message || 'Something went wrong. Please try again.'
      setError(message)
    } finally {
      setLoading(false)
    }
  }

  async function handleCreateVoiceover() {
    if (!result || voiceoverLoading) return
    const script = result.voiceover_script.trim()
    if (!script) {
      setVoiceoverError('Please write a voiceover script first.')
      return
    }

    const requestedLanguage = resultLanguage
    const seq = ++voiceoverSeqRef.current
    if (voiceoverUrlRef.current) {
      URL.revokeObjectURL(voiceoverUrlRef.current)
      voiceoverUrlRef.current = null
    }
    setVoiceoverUrl('')
    setVoiceoverError('')
    setVoiceoverLoading(true)

    try {
      const response = await fetch('/api/voiceover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ script, language: requestedLanguage }),
      })
      if (seq !== voiceoverSeqRef.current) return

      if (!response.ok) {
        let data = null
        try {
          data = await response.json()
        } catch {
          data = null
        }
        const message =
          data && typeof data.detail === 'string'
            ? data.detail
            : 'Could not create the voiceover. Make sure the backend is running and try again.'
        throw new Error(message)
      }

      const blob = await response.blob()
      if (seq !== voiceoverSeqRef.current) return
      if (!blob.size) {
        throw new Error('The server returned empty audio. Please try again.')
      }
      const url = URL.createObjectURL(blob)
      voiceoverUrlRef.current = url
      setVoiceoverUrl(url)
    } catch (err) {
      if (seq !== voiceoverSeqRef.current) return
      const message =
        err instanceof TypeError
          ? 'Could not reach the server. Check that the backend is running and try again.'
          : err.message || 'Could not create the voiceover. Please try again.'
      setVoiceoverError(message)
    } finally {
      if (seq === voiceoverSeqRef.current) setVoiceoverLoading(false)
    }
  }

  function updateResult(key, value) {
    if (key === 'voiceover_script') invalidateVoiceover()
    setResult((current) => (current ? { ...current, [key]: value } : current))
  }

  const shownSeconds = Math.min(MAX_RECORD_SECONDS, Math.ceil(elapsedSeconds))
  const languageName = language === 'hi' ? 'Hindi' : 'English'
  const resultLanguageName = resultLanguage === 'hi' ? 'हिंदी' : 'English'
  const currentStep = voiceoverLoading || voiceoverUrl ? 3 : loading || result ? 2 : 1
  const scriptWords = result
    ? result.voiceover_script.trim().split(/\s+/).filter(Boolean).length
    : 0
  const scriptSeconds = Math.max(1, Math.round(scriptWords / 2.4))
  const pendingLabel =
    pendingAudio?.source === 'recording' ? 'Your recording' : pendingAudio?.name || 'Audio clip'

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-cream font-sans text-ink">
      {/* Warm paper backdrop behind the hero */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[600px] overflow-hidden" aria-hidden="true">
        <div className="dot-fade absolute inset-0 bg-dot-grid opacity-70" />
        <div className="absolute -left-24 top-24 h-72 w-72 rounded-full bg-marigold/20 blur-3xl" />
        <div className="absolute -right-24 top-8 h-80 w-80 rounded-full bg-saffron/15 blur-3xl" />
      </div>

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 pt-5 sm:px-6 lg:px-8 lg:pt-7">
        <a href="#top" className="inline-flex items-center gap-3 rounded-2xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-saffron/20">
          <BrandMark className="h-11 w-11 drop-shadow-[0_8px_12px_rgba(242,107,29,0.22)]" />
          <span className="leading-none">
            <span className="block font-display text-[1.4rem] font-extrabold tracking-[-0.03em] text-ink">
              BolKe<span className="text-ember">Becho</span>
            </span>
            <span
              lang="hi"
              className="mt-1 block text-[0.65rem] font-bold uppercase tracking-[0.2em] text-ink/50"
            >
              बोलो · लिखो · बेचो
            </span>
          </span>
        </a>
        <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-paper/85 px-3 py-1.5 text-[11px] font-bold text-ink/65 shadow-sm backdrop-blur sm:px-3.5 sm:text-xs">
          <span className="h-1.5 w-1.5 rounded-full bg-[#1FA855]" />
          English + <span lang="hi">हिंदी</span>
        </span>
      </header>

      <main id="top" className="relative">
        <section className="mx-auto grid w-full max-w-6xl items-center gap-6 px-4 pb-9 pt-7 sm:px-6 sm:pb-12 sm:pt-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-8 lg:px-8 lg:pb-14 lg:pt-12">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-saffron/25 bg-paper/85 px-3.5 py-1.5 text-[11px] font-bold text-ink/70 shadow-sm backdrop-blur sm:text-xs">
              <span className="grid h-5 w-5 place-items-center rounded-full bg-saffron/15 text-ember">
                <SparklesIcon className="h-3 w-3" />
              </span>
              For WhatsApp &amp; Instagram sellers
            </span>

            <h1 className="mt-5 font-display text-[2.65rem] font-extrabold leading-[0.95] tracking-[-0.04em] text-ink min-[380px]:text-[3rem] sm:text-[4.1rem] lg:text-[4.7rem]">
              You talk shop.
              <br />
              We make{' '}
              <span className="relative inline-block whitespace-nowrap">
                <span className="relative z-10">the ad.</span>
                <svg
                  className="absolute -bottom-1.5 left-0 h-3 w-full text-saffron sm:-bottom-2 sm:h-4"
                  viewBox="0 0 260 18"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path
                    d="M5 12.5C59 4.5 128 3.5 255 8.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="7"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-ink/70 sm:text-lg">
              Describe your product out loud — or type it. Get an{' '}
              <strong className="font-bold text-ink">Instagram caption</strong>, a{' '}
              <strong className="font-bold text-ink">WhatsApp promo</strong>, and a{' '}
              <strong className="font-bold text-ink">voiceover</strong> that sound like you. In
              English or <span lang="hi" className="font-semibold text-ink">हिंदी</span>.
            </p>

            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2.5 text-sm font-semibold text-ink/70">
              {HERO_BENEFITS.map((benefit) => (
                <li key={benefit} className="inline-flex items-center gap-2">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#1FA855]/15 text-[#0B7A43]">
                    <CheckIcon className="h-3 w-3" />
                  </span>
                  {benefit}
                </li>
              ))}
            </ul>
          </div>

          <HeroPreview />
        </section>

        <section
          id="studio"
          className="relative z-10 mx-auto w-full max-w-6xl scroll-mt-4 px-4 pb-16 sm:px-6 lg:px-8 lg:pb-24"
        >
          <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-ember">
                Your ad studio
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-[-0.03em] text-ink sm:text-[2rem]">
                From one thought to a full ad.
              </h2>
            </div>
            <ProgressSteps
              currentStep={currentStep}
              voiceoverComplete={Boolean(voiceoverUrl) && !voiceoverLoading}
            />
          </div>

          <div className="relative overflow-hidden rounded-[32px] border border-line bg-paper shadow-card">
            <div
              className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-marigold/10"
              aria-hidden="true"
            />
            <form onSubmit={handleSubmit} noValidate className="relative p-4 sm:p-6 lg:p-8">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-ember">
                    Step 1
                  </p>
                  <h3 className="mt-1 font-display text-[1.65rem] font-bold leading-tight tracking-[-0.025em] text-ink sm:text-3xl">
                    Tell us what you sell
                  </h3>
                  <p className="mt-1.5 max-w-md text-sm leading-relaxed text-ink/65">
                    Talk it out, upload a clip, or type it. Nothing gets posted anywhere.
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Ad language"
                  className="inline-flex w-fit shrink-0 self-start rounded-full border border-line bg-cream p-1"
                >
                  <button
                    type="button"
                    onClick={() => setLanguage('en')}
                    aria-pressed={language === 'en'}
                    disabled={inputLocked || voiceoverLoading}
                    className={`h-10 rounded-full px-4 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-saffron/20 disabled:cursor-not-allowed disabled:opacity-60 ${
                      language === 'en'
                        ? 'bg-ink text-cream shadow-sm'
                        : 'text-ink/60 hover:text-ink'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setLanguage('hi')}
                    aria-pressed={language === 'hi'}
                    disabled={inputLocked || voiceoverLoading}
                    lang="hi"
                    className={`h-10 rounded-full px-4 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-saffron/20 disabled:cursor-not-allowed disabled:opacity-60 ${
                      language === 'hi'
                        ? 'bg-ink text-cream shadow-sm'
                        : 'text-ink/60 hover:text-ink'
                    }`}
                  >
                    हिन्दी
                  </button>
                </div>
              </div>

              {/* Voice recorder */}
              {recording ? (
                <div
                  role="group"
                  aria-label="Recording in progress"
                  className="mt-6 overflow-hidden rounded-[26px] bg-forest p-4 text-cream shadow-[0_18px_40px_-22px_rgba(21,37,30,0.9)] sm:p-6"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.18em] text-cream/85">
                      <span className="relative flex h-2.5 w-2.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FF7A6E] opacity-70" />
                        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#FF7A6E]" />
                      </span>
                      Recording
                    </span>
                    <span className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-cream/70">
                      Auto-stops at 30s
                    </span>
                  </div>

                  <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-10 shrink-0 items-center gap-[3px]" aria-hidden="true">
                        {WAVE_BARS.map((height, index) => (
                          <span
                            key={index}
                            className="wave-bar w-1 rounded-full bg-saffron"
                            style={{ height: `${height}px`, animationDelay: `${index * 90}ms` }}
                          />
                        ))}
                      </div>
                      <div>
                        <p className="font-display text-xl font-bold leading-none tracking-tight tabular-nums sm:text-2xl">
                          {formatClock(shownSeconds)}{' '}
                          <span className="text-sm font-medium text-cream/50">/ 00:30</span>
                        </p>
                        <p className="mt-2 text-xs leading-relaxed text-cream/65">
                          Listening… tap Stop when you&apos;re done.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={stopRecording}
                      aria-label="Stop recording"
                      className="inline-flex h-12 w-full shrink-0 items-center justify-center gap-2 rounded-full bg-ember px-6 text-sm font-bold text-white transition hover:bg-[#a93c08] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/20 sm:w-auto"
                    >
                      <span className="h-3 w-3 rounded-[3px] bg-white" aria-hidden="true" />
                      Stop
                    </button>
                  </div>

                  <div
                    className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/10"
                    role="progressbar"
                    aria-label="Recording progress"
                    aria-valuemin={0}
                    aria-valuemax={MAX_RECORD_SECONDS}
                    aria-valuenow={Math.min(MAX_RECORD_SECONDS, Math.round(elapsedSeconds))}
                  >
                    <div
                      className="h-full rounded-full bg-[linear-gradient(90deg,#F26B1D,#F5A623)] transition-[width] duration-200 ease-linear"
                      style={{
                        width: `${Math.min(100, (elapsedSeconds / MAX_RECORD_SECONDS) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div className="mt-6 rounded-[26px] border border-[#F6D7BF] bg-[#FFF3E6] p-4 sm:p-5">
                  <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
                    <button
                      type="button"
                      onClick={startRecording}
                      disabled={inputLocked}
                      aria-label={starting ? 'Starting recording' : 'Record voice (up to 30 seconds)'}
                      className="grid h-[82px] w-[82px] shrink-0 place-items-center rounded-full border-[5px] border-paper bg-saffron text-white shadow-[0_16px_30px_-12px_rgba(242,107,29,0.9)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#e35f13] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-saffron/30 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
                    >
                      {starting ? (
                        <Spinner className="h-7 w-7" />
                      ) : (
                        <MicIcon className="h-8 w-8" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-lg font-bold tracking-[-0.02em] text-ink">
                        {starting ? 'Opening your microphone…' : 'Say it out loud'}
                      </p>
                      <p className="mt-0.5 text-sm leading-relaxed text-ink/65">
                        Tap the mic and talk for up to 30 seconds. Recording stops on its own at
                        30s, so you can just speak naturally.
                      </p>
                    </div>
                    <div className="flex w-full flex-col items-center gap-1.5 sm:w-auto sm:items-end">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={inputLocked}
                        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-ink/15 bg-paper px-4 text-sm font-bold text-ink shadow-sm transition hover:border-ink/30 hover:bg-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/10 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                      >
                        <UploadIcon className="h-4 w-4" />
                        Upload audio
                      </button>
                      <span className="text-[11px] font-medium text-ink/55">
                        Up to 30 sec · 10 MB max
                      </span>
                    </div>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*,.mp3,.m4a,.mp4,.wav,.ogg,.oga,.opus,.webm,.flac,.aac"
                    onChange={handleAudioUpload}
                    disabled={inputLocked}
                    aria-label="Upload audio file"
                    className="sr-only"
                    tabIndex={-1}
                  />
                </div>
              )}

              {/* Audio preview */}
              {pendingAudio && !recording && (
                <div className="mt-4 rounded-[24px] border border-line bg-cream/70 p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                    <div className="min-w-0 flex-1">
                      <AudioPlayer
                        key={pendingAudio.url}
                        src={pendingAudio.url}
                        label={pendingLabel}
                        ariaLabel="Audio preview"
                        tone="light"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleTranscribe}
                        disabled={transcribing || inputLocked}
                        className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-ink px-5 text-sm font-bold text-cream transition hover:bg-forest focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/20 disabled:cursor-not-allowed disabled:opacity-50 lg:flex-none"
                      >
                        {transcribing ? (
                          <>
                            <Spinner className="h-4 w-4" />
                            Transcribing…
                          </>
                        ) : (
                          <>
                            <SparklesIcon className="h-4 w-4 text-marigold" />
                            Transcribe audio
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => replacePendingAudio(null)}
                        disabled={transcribing}
                        aria-label="Remove audio"
                        title="Remove audio"
                        className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-ink/10 bg-paper text-ink/60 transition hover:border-ink/25 hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/10 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <XIcon className="h-5 w-5" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-ink/65">
                    <ShieldCheckIcon className="mt-px h-3.5 w-3.5 shrink-0 text-[#0B7A43]" />
                    Clips go to Saaras for transcription and are not stored on the server.
                  </p>
                </div>
              )}

              {voiceError && <ErrorBanner className="mt-4">{voiceError}</ErrorBanner>}
              {voiceNotice && <NoticeBanner className="mt-4">{voiceNotice}</NoticeBanner>}

              {/* Description / transcript */}
              <div className="mt-6">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                  <label htmlFor="description" className="text-sm font-bold text-ink">
                    Product description{' '}
                    <span className="font-medium text-ink/55">or transcript</span>
                  </label>
                  <span className="text-xs text-ink/55">
                    The ad uses only the details in this box.
                  </span>
                </div>
                <textarea
                  id="description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={MAX_DESCRIPTION_CHARS}
                  rows={6}
                  placeholder="For example: I run a home bakery and make chocolate truffle cakes to order."
                  disabled={inputLocked}
                  className="mt-2.5 min-h-[150px] w-full resize-y rounded-[22px] border border-line bg-cream/60 px-4 py-4 text-base leading-relaxed text-ink shadow-[inset_0_1px_2px_rgba(47,30,12,0.04)] outline-none transition placeholder:text-ink/35 focus:border-saffron focus:bg-paper focus:ring-4 focus:ring-saffron/15 disabled:cursor-not-allowed disabled:opacity-60"
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={applySample}
                    disabled={inputLocked || voiceoverLoading}
                    title="Fill the box with a sample description"
                    className="group inline-flex h-10 items-center gap-2 rounded-full border border-dashed border-ink/20 px-3 text-xs font-bold text-ink/70 transition hover:border-saffron hover:bg-[#FFF3E6] hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-saffron/15 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span className="rounded-full bg-marigold/25 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-ink/75">
                      Sample
                    </span>
                    Try {SAMPLES[language].label}
                    <ArrowUpRightIcon className="h-3.5 w-3.5 text-ink/40 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ember" />
                  </button>
                  <span
                    className={`text-xs tabular-nums ${
                      description.length >= MAX_DESCRIPTION_CHARS
                        ? 'font-bold text-[#8F1D16]'
                        : 'text-ink/60'
                    }`}
                  >
                    {description.length.toLocaleString('en-IN')} /{' '}
                    {MAX_DESCRIPTION_CHARS.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {error && <ErrorBanner className="mt-5">{error}</ErrorBanner>}

              <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="submit"
                  disabled={inputLocked || voiceoverLoading || !description.trim()}
                  className="group inline-flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-ink px-7 text-base font-bold text-cream shadow-[0_18px_34px_-18px_rgba(30,27,24,0.85)] transition hover:bg-forest focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ink/20 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto sm:min-w-[268px]"
                >
                  {loading ? (
                    <>
                      <Spinner className="h-5 w-5" />
                      Writing your ad copy…
                    </>
                  ) : (
                    <>
                      <SparklesIcon className="h-5 w-5 text-marigold" />
                      Generate ad copy
                      <ArrowRightIcon className="h-4 w-4 transition group-hover:translate-x-0.5" />
                    </>
                  )}
                </button>
                <p className="flex items-start gap-2 text-xs leading-relaxed text-ink/60 sm:max-w-[290px] sm:items-center">
                  <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#0B7A43] sm:mt-0" />
                  Uses only the details you share. No invented prices, discounts or claims.
                </p>
              </div>
            </form>
          </div>

          {loading && (
            <section className="mt-10" aria-live="polite" aria-busy="true">
              <div className="mb-5 flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-saffron/15 text-ember">
                  <Spinner className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-bold text-ink">
                    Writing your ad copy in {languageName}…
                  </p>
                  <p className="text-xs leading-relaxed text-ink/60">
                    Sarvam 105B is drafting your caption, WhatsApp message and voiceover script.
                  </p>
                </div>
              </div>
              <div className="grid gap-5 lg:grid-cols-2" aria-hidden="true">
                <div className="h-72 animate-pulse rounded-[28px] border border-line bg-paper/75" />
                <div className="h-72 animate-pulse rounded-[28px] border border-line bg-paper/75" />
                <div className="h-64 animate-pulse rounded-[28px] bg-forest/85 lg:col-span-2" />
              </div>
            </section>
          )}

          {result && (
            <section ref={resultsRef} className="mt-10 scroll-mt-4" aria-live="polite">
              <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-ember">
                    Step 2 · Your ad copy
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-extrabold tracking-[-0.03em] text-ink sm:text-[2rem]">
                    Ready to post. Make it yours.
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink/65">
                    Every field is editable. Tweak a word, then copy it or create your voiceover.
                  </p>
                </div>
                <span className="inline-flex w-fit shrink-0 items-center gap-2 rounded-full border border-line bg-paper px-3.5 py-1.5 text-xs font-bold text-ink/70 shadow-sm">
                  <span className="h-2 w-2 rounded-full bg-[#1FA855]" />
                  Written in{' '}
                  <span lang={resultLanguage === 'hi' ? 'hi' : 'en'}>{resultLanguageName}</span>
                </span>
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                {/* Instagram caption card */}
                <article className="relative flex flex-col overflow-hidden rounded-[28px] border border-[#F1E1D7] bg-white shadow-card">
                  <div
                    className="h-1.5 w-full bg-[linear-gradient(90deg,#FEDA75_0%,#FA7E1E_28%,#D62976_58%,#962FBF_82%,#4F5BD5_100%)]"
                    aria-hidden="true"
                  />
                  <div className="flex flex-1 flex-col p-5 sm:p-6">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[linear-gradient(45deg,#FEDA75,#FA7E1E_30%,#D62976_62%,#962FBF)] p-[2px]">
                          <span className="grid h-full w-full place-items-center rounded-full bg-white">
                            <InstagramIcon className="h-5 w-5 text-[#C13584]" />
                          </span>
                        </span>
                        <div>
                          <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#B02A74]">
                            Instagram
                          </p>
                          <h3 className="font-display text-lg font-bold leading-tight tracking-[-0.02em] text-ink">
                            Caption
                          </h3>
                        </div>
                      </div>
                      <CopyButton text={result.instagram_caption} label="Instagram caption" />
                    </div>

                    <label htmlFor="instagram_caption" className="sr-only">
                      Instagram caption
                    </label>
                    <textarea
                      id="instagram_caption"
                      value={result.instagram_caption}
                      rows={6}
                      onChange={(event) => updateResult('instagram_caption', event.target.value)}
                      disabled={voiceoverLoading}
                      className="mt-4 min-h-[172px] w-full flex-1 resize-none rounded-2xl border border-transparent bg-[#FFF7F3] px-4 py-3.5 text-[15px] leading-relaxed text-ink outline-none transition hover:border-[#F3D9CB] focus:border-[#D62976]/50 focus:bg-white focus:ring-4 focus:ring-[#D62976]/10 disabled:cursor-not-allowed disabled:opacity-60"
                    />
                    <div className="mt-3 flex items-center justify-between gap-3 text-xs text-ink/60">
                      <span>Tap inside to edit the caption</span>
                      <span className="shrink-0 tabular-nums">
                        {result.instagram_caption.length} chars
                      </span>
                    </div>
                  </div>
                </article>

                {/* WhatsApp promo card */}
                <article className="relative flex flex-col overflow-hidden rounded-[28px] border border-[#CFE9D8] bg-[#EAF7EE] shadow-card">
                  <div className="wa-pattern flex flex-1 flex-col p-5 sm:p-6">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#1FA855] text-white shadow-sm">
                          <ChatIcon className="h-5 w-5" />
                        </span>
                        <div>
                          <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#0B7A43]">
                            WhatsApp
                          </p>
                          <h3 className="font-display text-lg font-bold leading-tight tracking-[-0.02em] text-ink">
                            Promo message
                          </h3>
                        </div>
                      </div>
                      <CopyButton text={result.whatsapp_message} label="WhatsApp message" />
                    </div>

                    <div className="mt-4 flex flex-1 flex-col">
                      <div className="flex flex-1 flex-col rounded-[20px] rounded-tl-md border border-[#C7E8D0] bg-[#D9FDD3] px-4 pb-2.5 pt-3.5 shadow-[0_2px_2px_rgba(16,60,38,0.05)] transition focus-within:border-[#1FA855]/50 focus-within:ring-4 focus-within:ring-[#1FA855]/12">
                        <label htmlFor="whatsapp_message" className="sr-only">
                          WhatsApp promo message
                        </label>
                        <textarea
                          id="whatsapp_message"
                          value={result.whatsapp_message}
                          rows={6}
                          onChange={(event) =>
                            updateResult('whatsapp_message', event.target.value)
                          }
                          disabled={voiceoverLoading}
                          className="min-h-[148px] w-full flex-1 resize-none border-0 bg-transparent p-0 text-[15px] leading-relaxed text-[#102A1B] outline-none placeholder:text-[#102A1B]/40 disabled:cursor-not-allowed disabled:opacity-60"
                        />
                        <div className="mt-2 flex items-center justify-end gap-1 text-[11px] font-semibold text-[#3B6E55]/75">
                          <span className="tabular-nums">
                            {result.whatsapp_message.length} chars
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>now</span>
                          <CheckCheckIcon className="h-3.5 w-3.5 text-[#2C8B6B]" />
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3 text-xs text-ink/60">
                      <span>Tap inside the bubble to edit</span>
                      <span className="shrink-0">Paste it straight into a chat</span>
                    </div>
                  </div>
                </article>

                {/* Voiceover card */}
                <article className="relative overflow-hidden rounded-[28px] bg-forest p-5 text-cream shadow-[0_28px_60px_-30px_rgba(21,37,30,0.85)] sm:p-6 lg:col-span-2">
                  <div
                    className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-saffron/20 blur-3xl"
                    aria-hidden="true"
                  />
                  <div
                    className="pointer-events-none absolute -bottom-24 left-1/3 h-48 w-48 rounded-full bg-marigold/10 blur-3xl"
                    aria-hidden="true"
                  />

                  <div className="relative">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-saffron text-white shadow-[0_10px_22px_-8px_rgba(242,107,29,0.9)]">
                          <AudioLinesIcon className="h-5 w-5" />
                        </span>
                        <div>
                          <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-marigold">
                            Voiceover
                          </p>
                          <h3 className="font-display text-lg font-bold leading-tight tracking-[-0.02em] text-cream">
                            Give your ad a voice
                          </h3>
                        </div>
                      </div>
                      <CopyButton
                        text={result.voiceover_script}
                        label="voiceover script"
                        tone="dark"
                      />
                    </div>

                    <label htmlFor="voiceover_script" className="sr-only">
                      Voiceover script
                    </label>
                    <textarea
                      id="voiceover_script"
                      value={result.voiceover_script}
                      rows={4}
                      onChange={(event) => updateResult('voiceover_script', event.target.value)}
                      disabled={voiceoverLoading}
                      className="mt-4 min-h-[116px] w-full resize-y rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3.5 text-[15px] leading-relaxed text-cream outline-none transition placeholder:text-cream/35 hover:border-white/20 focus:border-marigold/70 focus:bg-white/[0.09] focus:ring-4 focus:ring-marigold/10 disabled:cursor-not-allowed disabled:opacity-50"
                    />
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-cream/60">
                      <span>
                        Spoken by Bulbul in {resultLanguage === 'hi' ? 'Hindi' : 'English'}
                      </span>
                      <span className="tabular-nums">
                        {scriptWords} {scriptWords === 1 ? 'word' : 'words'}
                        {scriptWords > 0 ? ` · ~${scriptSeconds} sec read` : ''}
                      </span>
                    </div>

                    <div className="mt-5 border-t border-white/10 pt-5">
                      {voiceoverLoading ? (
                        <div
                          className="flex flex-col gap-3 sm:flex-row sm:items-center"
                          role="status"
                          aria-live="polite"
                        >
                          <span className="inline-flex h-12 w-full shrink-0 items-center justify-center gap-2.5 rounded-full bg-ember px-6 text-sm font-bold text-white sm:w-auto">
                            <span className="flex h-4 items-center gap-0.5" aria-hidden="true">
                              {[9, 15, 11, 16].map((height, index) => (
                                <span
                                  key={index}
                                  className="wave-bar w-1 rounded-full bg-white"
                                  style={{
                                    height: `${height}px`,
                                    animationDelay: `${index * 110}ms`,
                                  }}
                                />
                              ))}
                            </span>
                            Creating voiceover…
                          </span>
                          <p className="text-sm leading-relaxed text-cream/65">
                            Bulbul is voicing your script. This usually takes a few seconds.
                          </p>
                        </div>
                      ) : voiceoverUrl ? (
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                          <div className="min-w-0 flex-1">
                            <AudioPlayer
                              key={voiceoverUrl}
                              src={voiceoverUrl}
                              label="Your voiceover"
                              ariaLabel="Generated voiceover"
                              tone="dark"
                            />
                          </div>
                          <a
                            href={voiceoverUrl}
                            download="bolkebecho-voiceover.wav"
                            className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-cream px-5 text-sm font-bold text-ink transition hover:bg-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/25"
                          >
                            <DownloadIcon className="h-4 w-4" />
                            Download audio (WAV)
                          </a>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                          <button
                            type="button"
                            onClick={handleCreateVoiceover}
                            disabled={
                              voiceoverLoading ||
                              inputLocked ||
                              !result.voiceover_script.trim()
                            }
                            className="inline-flex h-12 w-full shrink-0 items-center justify-center gap-2.5 rounded-full bg-ember px-6 text-sm font-bold text-white shadow-[0_12px_26px_-12px_rgba(242,107,29,0.9)] transition hover:bg-[#a93c08] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-marigold/30 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
                          >
                            <AudioLinesIcon className="h-5 w-5" />
                            Create voiceover (
                            {resultLanguage === 'hi' ? 'Hindi' : 'English'})
                          </button>
                          <p className="text-sm leading-relaxed text-cream/65">
                            Bulbul reads the script above in a natural{' '}
                            {resultLanguage === 'hi' ? 'Hindi' : 'English'} voice. Edit the
                            script and create it again to refresh the audio.
                          </p>
                        </div>
                      )}

                      {voiceoverError && (
                        <div
                          role="alert"
                          className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#FFB4A8]/25 bg-[#FF6B5E]/10 px-4 py-3 text-sm font-medium leading-relaxed text-[#FFC9C1]"
                        >
                          <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{voiceoverError}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              </div>
            </section>
          )}
        </section>
      </main>

      <footer className="relative z-10 border-t border-line/70 bg-paper/50">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-2.5 px-4 py-6 text-xs text-ink/65 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p className="inline-flex items-center gap-2 font-semibold text-ink/75">
            <BrandMark className="h-5 w-5" />
            BolKeBecho · Speak it, sell it.
          </p>
          <p>Built with Sarvam AI · Sarvam 105B · Saaras v4 · Bulbul v4 Flash</p>
        </div>
      </footer>
    </div>
  )
}

export default App
