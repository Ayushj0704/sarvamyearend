import test from 'node:test'
import assert from 'node:assert/strict'

import { ApiError } from '../src/lib/api.js'
import { transcribeAudio } from '../src/features/voice/api.js'
import {
  MAX_AUDIO_FILE_BYTES,
  extensionForMimeType,
  formatDuration,
  getRecorderMimeType,
  recordingErrorMessage,
  validateAudioFile,
} from '../src/features/voice/media.js'

test('formatDuration formats recording time as minutes and seconds', () => {
  assert.equal(formatDuration(0), '0:00')
  assert.equal(formatDuration(7), '0:07')
  assert.equal(formatDuration(30), '0:30')
  assert.equal(formatDuration(65), '1:05')
  assert.equal(formatDuration(-3), '0:00')
  assert.equal(formatDuration(Number.NaN), '0:00')
})

test('validateAudioFile rejects missing, empty and oversized files', () => {
  assert.match(validateAudioFile(null), /Choose an audio file first/)
  assert.match(validateAudioFile({ size: 0 }), /empty/)
  assert.match(
    validateAudioFile({ size: MAX_AUDIO_FILE_BYTES + 1 }),
    /too large/,
  )
  assert.equal(validateAudioFile({ size: 1024 }), '')
  assert.equal(validateAudioFile({ size: MAX_AUDIO_FILE_BYTES }), '')
})

test('extensionForMimeType maps supported audio MIME types safely', () => {
  assert.equal(extensionForMimeType('audio/webm;codecs=opus'), 'webm')
  assert.equal(extensionForMimeType('audio/mp4'), 'm4a')
  assert.equal(extensionForMimeType('audio/ogg;codecs=opus'), 'ogg')
  assert.equal(extensionForMimeType('audio/mpeg'), 'mp3')
  assert.equal(extensionForMimeType(''), 'webm')
  assert.equal(extensionForMimeType('audio/unknown'), 'webm')
})

test('getRecorderMimeType picks the first supported candidate', () => {
  const FakeRecorder = {
    isTypeSupported(type) {
      return type === 'audio/mp4' || type === 'audio/ogg;codecs=opus'
    },
  }
  assert.equal(getRecorderMimeType(FakeRecorder), 'audio/mp4')

  const NothingSupported = { isTypeSupported: () => false }
  assert.equal(getRecorderMimeType(NothingSupported), '')
  assert.equal(getRecorderMimeType(undefined), '')
})

test('recordingErrorMessage explains permission, missing mic and busy errors', () => {
  assert.match(
    recordingErrorMessage({ name: 'NotAllowedError' }),
    /Microphone access was blocked/,
  )
  assert.match(
    recordingErrorMessage({ name: 'NotFoundError' }),
    /No microphone was found/,
  )
  assert.match(
    recordingErrorMessage({ name: 'NotReadableError' }),
    /microphone is busy/,
  )
  assert.match(recordingErrorMessage({ name: 'WeirdError' }), /Could not start/)
})

test('transcribeAudio uploads one file as multipart and trims the transcript', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options })
    return new Response(
      JSON.stringify({ transcript: '  New Year gifting  ', language_code: 'en-IN' }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )
  }

  try {
    const file = new File(['audio-bytes'], 'occ.webm', { type: 'audio/webm' })
    const result = await transcribeAudio({ file })
    assert.deepEqual(result, { transcript: 'New Year gifting' })
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, '/api/transcribe')
    assert.equal(calls[0].options.method, 'POST')
    assert.equal(calls[0].options.body instanceof FormData, true)
    const uploaded = calls[0].options.body.get('file')
    assert.equal(uploaded.name, 'occ.webm')
    assert.equal(uploaded.type, 'audio/webm')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('transcribeAudio rejects an empty transcript without retrying', async () => {
  const originalFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = async () => {
    calls += 1
    return new Response(JSON.stringify({ transcript: '   ' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  }

  try {
    await assert.rejects(
      () =>
        transcribeAudio({
          file: new File(['audio'], 'occ.webm', { type: 'audio/webm' }),
        }),
      (error) =>
        error instanceof ApiError &&
        error.status === 422 &&
        error.message.includes('No speech'),
    )
    assert.equal(calls, 1)
  } finally {
    globalThis.fetch = originalFetch
  }
})
