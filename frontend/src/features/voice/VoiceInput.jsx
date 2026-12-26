import { useEffect, useId, useRef, useState } from 'react'
import Spinner from '../../components/Spinner.jsx'
import { ApiError } from '../../lib/api.js'
import { transcribeAudio } from './api.js'
import {
  MAX_RECORDING_SECONDS,
  extensionForMimeType,
  formatDuration,
  getRecorderMimeType,
  isRecordingSupported,
  recordingErrorMessage,
  validateAudioFile,
} from './media.js'

const AUTO_STOP_MS = MAX_RECORDING_SECONDS * 1000 - 500

const ACCEPTED_AUDIO_TYPES =
  '.wav,.mp3,.aac,.m4a,.aiff,.ogg,.opus,.flac,.mp4,.amr,.wma,.webm,audio/*'

function MicIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-5 w-5">
      <path
        d="M12 15.5a3.5 3.5 0 0 0 3.5-3.5V6a3.5 3.5 0 1 0-7 0v6a3.5 3.5 0 0 0 3.5 3.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

function StopIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-5 w-5">
      <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" />
    </svg>
  )
}

function VoiceInput({
  onTranscript,
  onBusyChange,
  buttonLabel = 'Record voice',
  hint = '',
  disabled = false,
}) {
  const fileInputId = useId()
  const fileInputRef = useRef(null)
  const [phase, setPhase] = useState('idle')
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  const isMountedRef = useRef(true)
  const recorderRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])
  const discardRef = useRef(false)
  const intervalRef = useRef(null)
  const autoStopRef = useRef(null)
  const abortRef = useRef(null)
  const onTranscriptRef = useRef(onTranscript)
  const onBusyChangeRef = useRef(onBusyChange)

  useEffect(() => {
    onTranscriptRef.current = onTranscript
    onBusyChangeRef.current = onBusyChange
  }, [onTranscript, onBusyChange])

  useEffect(() => {
    onBusyChangeRef.current?.(phase !== 'idle')
  }, [phase])

  useEffect(() => {
    isMountedRef.current = true
    discardRef.current = false

    return () => {
      isMountedRef.current = false
      discardRef.current = true
      clearTimers()
      abortRef.current?.abort()

      const recorder = recorderRef.current
      if (recorder && recorder.state !== 'inactive') {
        recorder.ondataavailable = null
        recorder.onstop = null
        recorder.onerror = null
        try {
          recorder.stop()
        } catch {
          // The recorder may already be stopping.
        }
      }
      recorderRef.current = null
      stopStream()
    }
  }, [])

  function clearTimers() {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
    if (autoStopRef.current !== null) {
      clearTimeout(autoStopRef.current)
      autoStopRef.current = null
    }
  }

  function stopStream() {
    const stream = streamRef.current
    streamRef.current = null
    stream?.getTracks?.().forEach((track) => track.stop())
  }

  function abortRecording(message) {
    discardRef.current = true
    clearTimers()
    stopStream()

    const recorder = recorderRef.current
    recorderRef.current = null
    if (recorder && recorder.state !== 'inactive') {
      recorder.ondataavailable = null
      recorder.onstop = null
      recorder.onerror = null
      try {
        recorder.stop()
      } catch {
        // The recorder may already be stopping.
      }
    }

    if (isMountedRef.current) {
      setPhase('idle')
      if (message) setError(message)
    }
  }

  async function transcribeFile(file) {
    if (!isMountedRef.current) return
    setError('')
    setInfo('')
    setPhase('transcribing')

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const result = await transcribeAudio({
        file,
        signal: controller.signal,
      })
      if (!isMountedRef.current) return
      setInfo('Transcript added. You can edit it in the text box before continuing.')
      onTranscriptRef.current?.(result.transcript)
    } catch (caught) {
      if (!isMountedRef.current || caught?.name === 'AbortError') return
      setError(
        caught instanceof ApiError
          ? caught.message
          : 'Could not turn that audio into text. Please try again or type instead.',
      )
    } finally {
      if (abortRef.current === controller) abortRef.current = null
      if (isMountedRef.current) setPhase('idle')
    }
  }

  function handleRecorderStopped(recorder, preferredMime) {
    clearTimers()
    stopStream()
    recorderRef.current = null

    const chunks = chunksRef.current
    chunksRef.current = []

    if (discardRef.current) {
      discardRef.current = false
      return
    }
    if (chunks.length === 0) {
      setPhase('idle')
      setError('No audio was recorded. Try again, or type instead.')
      return
    }

    const rawMime = recorder.mimeType || preferredMime || 'audio/webm'
    const mimeType =
      rawMime.split(';', 1)[0].trim().toLowerCase() || 'audio/webm'
    const extension = extensionForMimeType(mimeType)
    const blob = new Blob(chunks, { type: mimeType })
    const file =
      typeof File === 'function'
        ? new File([blob], `voice-input.${extension}`, { type: mimeType })
        : blob

    void transcribeFile(file)
  }

  function stopRecording() {
    const recorder = recorderRef.current
    if (!recorder || recorder.state === 'inactive') return
    clearTimers()
    setPhase('transcribing')
    try {
      recorder.stop()
    } catch {
      abortRecording(
        'Could not stop the recording. Please try again or type instead.',
      )
    }
  }

  async function startRecording() {
    if (disabled || phase !== 'idle') return
    setError('')
    setInfo('')

    if (!isRecordingSupported()) {
      setError(
        "Voice recording isn't supported in this browser. Upload an audio file or type instead.",
      )
      return
    }

    setPhase('requesting')
    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (caught) {
      if (!isMountedRef.current) return
      setPhase('idle')
      setError(recordingErrorMessage(caught))
      return
    }

    if (!isMountedRef.current) {
      stream.getTracks?.().forEach((track) => track.stop())
      return
    }

    const preferredMime = getRecorderMimeType()
    let recorder
    try {
      recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream)
    } catch {
      try {
        recorder = new MediaRecorder(stream)
      } catch {
        stream.getTracks?.().forEach((track) => track.stop())
        setPhase('idle')
        setError(
          'Could not start recording in this browser. Upload an audio file or type instead.',
        )
        return
      }
    }

    streamRef.current = stream
    recorderRef.current = recorder
    chunksRef.current = []
    discardRef.current = false

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) chunksRef.current.push(event.data)
    }
    recorder.onerror = () => {
      if (!isMountedRef.current) return
      abortRecording(
        'Recording stopped unexpectedly. Check your microphone and try again, or type instead.',
      )
    }
    recorder.onstop = () => {
      if (!isMountedRef.current) return
      handleRecorderStopped(recorder, preferredMime)
    }

    try {
      recorder.start()
    } catch {
      recorderRef.current = null
      stopStream()
      setPhase('idle')
      setError(
        'Could not start recording. Check your microphone and try again, or type instead.',
      )
      return
    }

    setPhase('recording')
    setElapsed(0)
    const startedAt = Date.now()
    intervalRef.current = setInterval(() => {
      if (!isMountedRef.current) return
      setElapsed(
        Math.min(
          MAX_RECORDING_SECONDS,
          Math.floor((Date.now() - startedAt) / 1000),
        ),
      )
    }, 250)
    autoStopRef.current = setTimeout(() => {
      if (!isMountedRef.current) return
      stopRecording()
    }, AUTO_STOP_MS)
  }

  function handleMicClick() {
    if (phase === 'recording') {
      stopRecording()
      return
    }
    if (phase === 'idle') void startRecording()
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || disabled || phase !== 'idle') return

    setError('')
    setInfo('')
    const validationError = validateAudioFile(file)
    if (validationError) {
      setError(validationError)
      return
    }
    void transcribeFile(file)
  }

  const isRecording = phase === 'recording'
  const isBusy = phase === 'requesting' || phase === 'transcribing'
  const micDisabled = (disabled && !isRecording) || isBusy
  const uploadDisabled = disabled || phase !== 'idle'

  let micButtonText = buttonLabel
  if (phase === 'requesting') micButtonText = 'Starting microphone…'
  else if (isRecording) micButtonText = 'Stop recording'
  else if (phase === 'transcribing') micButtonText = 'Transcribing…'

  let statusText = ''
  if (phase === 'requesting') statusText = 'Waiting for microphone permission…'
  else if (isRecording) {
    statusText = `Recording… ${formatDuration(elapsed)} / ${formatDuration(MAX_RECORDING_SECONDS)}`
  } else if (phase === 'transcribing') {
    statusText = 'Turning your voice into text…'
  }

  const micButtonClass = isRecording
    ? 'bg-red-600 text-white ring-4 ring-red-100 hover:bg-red-700'
    : 'bg-stone-900 text-stone-50 hover:bg-stone-700'

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleMicClick}
          disabled={micDisabled}
          aria-pressed={isRecording}
          className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 disabled:cursor-not-allowed disabled:opacity-60 ${micButtonClass}`}
        >
          {isBusy ? (
            <Spinner />
          ) : isRecording ? (
            <StopIcon />
          ) : (
            <MicIcon />
          )}
          {micButtonText}
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploadDisabled}
          className="inline-flex min-h-12 items-center justify-center rounded-full border border-stone-300 bg-white px-5 py-3 text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Upload audio
        </button>
        <input
          id={fileInputId}
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_AUDIO_TYPES}
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {statusText ? (
        <p
          aria-live="polite"
          className={`mt-3 flex items-center gap-2 text-sm font-medium ${
            isRecording ? 'text-red-700' : 'text-stone-600'
          }`}
        >
          {isRecording ? (
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-red-600"
            />
          ) : null}
          {statusText}
        </p>
      ) : null}

      {hint ? <p className="mt-2 text-sm leading-relaxed text-stone-600">{hint}</p> : null}

      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm leading-relaxed text-red-950"
        >
          {error}
        </p>
      ) : null}

      {info ? (
        <p
          role="status"
          className="mt-3 text-sm leading-relaxed text-emerald-800"
        >
          {info}
        </p>
      ) : null}
    </div>
  )
}

export default VoiceInput
