import { ApiError, apiRequest } from '../../lib/api.js'

export async function transcribeAudio({ file, signal } = {}) {
  const formData = new FormData()
  formData.append('file', file, file?.name || 'audio.webm')

  const data = await apiRequest('/api/transcribe', {
    method: 'POST',
    body: formData,
    signal,
  })
  const transcript =
    typeof data?.transcript === 'string' ? data.transcript.trim() : ''
  if (!transcript) {
    throw new ApiError(
      'No speech was detected in the audio. Try again or type instead.',
      422,
    )
  }
  return { transcript }
}
