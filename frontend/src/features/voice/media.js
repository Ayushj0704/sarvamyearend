/**
 * Browser recording and audio-upload helpers.
 * Limits follow the Saaras v4 REST docs: 30 seconds per clip.
 */

export const MAX_RECORDING_SECONDS = 30
export const MAX_AUDIO_FILE_BYTES = 10 * 1024 * 1024

const RECORDER_MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/mpeg',
]

const EXTENSIONS_BY_MIME = {
  'audio/webm': 'webm',
  'video/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/mp4': 'm4a',
  'video/mp4': 'mp4',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/aac': 'aac',
  'audio/flac': 'flac',
  'audio/aiff': 'aiff',
  'audio/amr': 'amr',
  'audio/x-ms-wma': 'wma',
}

export function getRecorderMimeType(
  MediaRecorderImpl = globalThis.MediaRecorder,
) {
  if (
    !MediaRecorderImpl ||
    typeof MediaRecorderImpl.isTypeSupported !== 'function'
  ) {
    return ''
  }
  return (
    RECORDER_MIME_CANDIDATES.find((type) => {
      try {
        return MediaRecorderImpl.isTypeSupported(type)
      } catch {
        return false
      }
    }) ?? ''
  )
}

export function extensionForMimeType(mimeType) {
  const baseType = String(mimeType || '')
    .split(';', 1)[0]
    .trim()
    .toLowerCase()
  return EXTENSIONS_BY_MIME[baseType] ?? 'webm'
}

export function formatDuration(totalSeconds) {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0))
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return `${minutes}:${String(remainder).padStart(2, '0')}`
}

export function validateAudioFile(file) {
  if (!file || typeof file.size !== 'number') {
    return 'Choose an audio file first.'
  }
  if (file.size === 0) {
    return 'That audio file is empty. Choose another file or record again.'
  }
  if (file.size > MAX_AUDIO_FILE_BYTES) {
    return 'Audio file is too large. Choose a clip of 30 seconds or less (under 10 MB).'
  }
  return ''
}

export function isRecordingSupported(nav = globalThis.navigator) {
  return (
    typeof globalThis.MediaRecorder !== 'undefined' &&
    typeof nav?.mediaDevices?.getUserMedia === 'function'
  )
}

export function recordingErrorMessage(error) {
  switch (error?.name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'Microphone access was blocked. Allow microphone access in your browser, upload an audio file, or type instead.'
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No microphone was found. Upload an audio file or type instead.'
    case 'NotReadableError':
    case 'TrackStartError':
      return 'Your microphone is busy in another app. Close it and try again, upload an audio file, or type instead.'
    case 'OverconstrainedError':
      return 'This microphone is not available. Try another microphone, upload an audio file, or type instead.'
    default:
      return 'Could not start recording. Check your microphone, upload an audio file, or type instead.'
  }
}
