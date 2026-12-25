export const MAX_AUDIO_BYTES = 10 * 1024 * 1024
export const MAX_RECORD_SECONDS = 30
export const RECORD_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
]

export function extensionForMimeType(mimeType) {
  if (mimeType.includes('mp4')) return 'm4a'
  if (mimeType.includes('ogg')) return 'ogg'
  if (mimeType.includes('mpeg')) return 'mp3'
  if (mimeType.includes('wav')) return 'wav'
  return 'webm'
}

export function formatClock(seconds) {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  const minutes = String(Math.floor(safe / 60)).padStart(2, '0')
  const remainder = String(safe % 60).padStart(2, '0')
  return `${minutes}:${remainder}`
}

export function readAudioDuration(file) {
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
