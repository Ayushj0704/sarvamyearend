import { useEffect, useRef, useState } from 'react'
import './App.css'

const RESULT_FIELDS = [
  { key: 'instagram_caption', label: 'Instagram caption', rows: 5 },
  { key: 'whatsapp_message', label: 'WhatsApp message', rows: 5 },
  { key: 'voiceover_script', label: 'Voiceover script', rows: 4 },
]

const MAX_DESCRIPTION_CHARS = 2000
const MAX_AUDIO_BYTES = 10 * 1024 * 1024
const MAX_RECORD_SECONDS = 30
const RECORD_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
]

function extensionForMimeType(mimeType) {
  if (mimeType.includes('mp4')) return 'm4a'
  if (mimeType.includes('ogg')) return 'ogg'
  if (mimeType.includes('mpeg')) return 'mp3'
  if (mimeType.includes('wav')) return 'wav'
  return 'webm'
}

function readAudioDuration(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const audio = new Audio()
    let settled = false

    const finish = (error, duration) => {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      audio.onloadedmetadata = null
      audio.onerror = null
      URL.revokeObjectURL(url)
      audio.removeAttribute('src')
      if (error) reject(error)
      else resolve(duration)
    }

    const timeout = setTimeout(
      () => finish(new Error('Could not read audio length.')),
      5000,
    )
    audio.preload = 'metadata'
    audio.onloadedmetadata = () => finish(null, audio.duration)
    audio.onerror = () => finish(new Error('Could not read audio file.'))
    audio.src = url
  })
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

  const inputLocked = loading || starting || recording || transcribing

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

      setResult(data)
    } catch (err) {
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

  return (
    <main className="app">
      <h1>BolKeBecho</h1>
      <p className="tagline">Describe your product. Get ready-to-share ad copy.</p>

      <form onSubmit={handleSubmit}>
        <fieldset>
          <legend>Ad language</legend>
          <label>
            <input
              type="radio"
              name="language"
              value="en"
              checked={language === 'en'}
              onChange={(event) => setLanguage(event.target.value)}
              disabled={inputLocked}
            />
            English
          </label>
          <label>
            <input
              type="radio"
              name="language"
              value="hi"
              checked={language === 'hi'}
              onChange={(event) => setLanguage(event.target.value)}
              disabled={inputLocked}
            />
            हिन्दी
          </label>
        </fieldset>

        <section className="voice-input" aria-label="Voice input">
          <div className="voice-controls">
            {!recording ? (
              <button
                type="button"
                className="record-button"
                onClick={startRecording}
                disabled={inputLocked}
              >
                {starting ? 'Starting…' : '● Record voice'}
              </button>
            ) : (
              <button
                type="button"
                className="record-button is-recording"
                onClick={stopRecording}
              >
                ■ Stop recording ({shownSeconds}s / {MAX_RECORD_SECONDS}s)
              </button>
            )}
            <label className="upload-label">
              Or upload audio:
              <input
                type="file"
                accept="audio/*,.mp3,.m4a,.mp4,.wav,.ogg,.oga,.opus,.webm,.flac,.aac"
                onChange={handleAudioUpload}
                disabled={inputLocked}
              />
            </label>
          </div>

          {recording && (
            <p className="recording-status" role="status">
              Recording… speak now. Stops automatically at {MAX_RECORD_SECONDS} seconds.
            </p>
          )}
          <p className="hint">
            Record or upload up to {MAX_RECORD_SECONDS} seconds, or type below instead. Speech
            is transcribed with Saaras; you can edit the transcript before generating.
          </p>

          {voiceError && (
            <p className="error" role="alert">
              {voiceError}
            </p>
          )}
          {voiceNotice && (
            <p className="notice" role="status">
              {voiceNotice}
            </p>
          )}

          {pendingAudio && !recording && (
            <div className="audio-preview">
              <audio controls src={pendingAudio.url} aria-label="Audio preview" />
              <button
                type="button"
                onClick={handleTranscribe}
                disabled={transcribing || inputLocked}
              >
                {transcribing ? 'Transcribing…' : 'Transcribe audio'}
              </button>
              <button
                type="button"
                onClick={() => replacePendingAudio(null)}
                disabled={transcribing}
              >
                Remove
              </button>
              <span className="hint">
                {pendingAudio.name}
                {pendingAudio.duration ? ` · ${Math.round(pendingAudio.duration)}s` : ''}
              </span>
            </div>
          )}
        </section>

        <label htmlFor="description">Describe your product or business (or edit the transcript)</label>
        <textarea
          id="description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={MAX_DESCRIPTION_CHARS}
          rows={6}
          placeholder="For example: I run a home bakery and make chocolate truffle cakes to order."
          disabled={inputLocked}
        />
        <p className="hint">
          {description.length}/{MAX_DESCRIPTION_CHARS} characters. The ad uses only the details
          in this box.
        </p>

        <button
          type="submit"
          disabled={inputLocked || voiceoverLoading || !description.trim()}
        >
          {loading ? 'Generating ad copy…' : 'Generate ad copy'}
        </button>
      </form>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {result && (
        <section className="results" aria-live="polite">
          <h2>Your ad copy</h2>
          {RESULT_FIELDS.map((field) => (
            <div key={field.key}>
              <label htmlFor={field.key}>{field.label}</label>
              <textarea
                id={field.key}
                value={result[field.key]}
                rows={field.rows}
                onChange={(event) => updateResult(field.key, event.target.value)}
                disabled={voiceoverLoading}
              />
            </div>
          ))}
          <p className="hint">
            You can edit any field above. The ad copy uses only the details you provided.
          </p>

          <div className="voiceover-box">
            <h3>Voiceover audio</h3>
            <button
              type="button"
              onClick={handleCreateVoiceover}
              disabled={voiceoverLoading || inputLocked || !result.voiceover_script.trim()}
            >
              {voiceoverLoading
                ? 'Creating voiceover…'
                : `Create voiceover (${resultLanguage === 'hi' ? 'Hindi' : 'English'})`}
            </button>
            <p className="hint">
              Bulbul reads the voiceover script above in{' '}
              {resultLanguage === 'hi' ? 'Hindi' : 'English'}. If you edit the script, create
              the voiceover again to update the audio.
            </p>
            {voiceoverError && (
              <p className="error" role="alert">
                {voiceoverError}
              </p>
            )}
            {voiceoverUrl && (
              <div className="voiceover-result">
                <audio controls src={voiceoverUrl} aria-label="Generated voiceover" />
                <a href={voiceoverUrl} download="bolkebecho-voiceover.wav">
                  Download audio (WAV)
                </a>
              </div>
            )}
          </div>
        </section>
      )}
    </main>
  )
}

export default App
