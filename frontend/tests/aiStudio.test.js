import test from 'node:test'
import assert from 'node:assert/strict'

import {
  base64ToBlob,
  buildAiPosterBody,
  buildLocalPosterPrompt,
  normalizeAiStatus,
  requestAiPoster,
  requestBetaVideo,
  requestLinkContext,
} from '../src/features/ads/aiStudioApi.js'
import { ApiError } from '../src/lib/api.js'

const AD = {
  id: 'ad_1',
  projectId: 'prj_1',
  occasion: 'Diwali gifting',
  language: 'mai',
  idea: { title: 'Gift the glow', reason: 'Warm festive gifts.' },
  creativeDirection: {
    headline: 'Light up every home',
    subheadline: 'Handmade soy candles',
    cta: 'Order the gift set',
    palette: 'amber',
    posterLayout: 'frame',
  },
}

const PROFILE = {
  businessName: 'Meera Candles',
  products: 'Handmade soy candles',
  prices: 'Gift set Rs 799',
  tone: 'friendly',
  language: 'en',
  productLink: 'https://meera.example/candles',
  productInsights: 'Jasmine and sandalwood soy wax in glass jars.',
  socialLinks: { instagram: 'https://instagram.com/meeracandles' },
  socialInsights: [
    {
      platform: 'instagram',
      handle: '@meeracandles',
      summary: 'Customers ask for Diwali gift wrapping.',
    },
  ],
}

test('AI poster payload keeps ad language, direction and grounded context', () => {
  const body = buildAiPosterBody({
    ad: AD,
    profile: PROFILE,
    idempotencyKey: 'poster-click-123456',
  })
  assert.equal(body.business_name, 'Meera Candles')
  assert.equal(body.language, 'mai')
  assert.equal(body.headline, 'Light up every home')
  assert.equal(body.subheadline, 'Handmade soy candles')
  assert.equal(body.cta, 'Order the gift set')
  assert.equal(body.palette, 'amber')
  assert.equal(body.poster_layout, 'frame')
  assert.equal(body.product_link, 'https://meera.example/candles')
  assert.match(body.social_context, /@meeracandles/)
  assert.match(body.social_context, /Diwali gift wrapping/)
  assert.equal(body.route, '')
  assert.equal(body.idempotency_key, 'poster-click-123456')
  assert.equal(body.logo_data_url, '')

  const retry = buildAiPosterBody({
    ad: AD,
    profile: PROFILE,
    route: 'replicate.image-gen.flux-schnell',
  })
  assert.equal(retry.route, 'replicate.image-gen.flux-schnell')
})

test('AI poster payload sends a valid project logo and rejects invalid logo data', () => {
  const logoDataUrl = 'data:image/png;base64,aGk='
  const body = buildAiPosterBody({
    ad: AD,
    profile: { ...PROFILE, logoDataUrl },
  })
  assert.equal(body.logo_data_url, logoDataUrl)

  const invalid = buildAiPosterBody({
    ad: AD,
    profile: { ...PROFILE, logoDataUrl: 'data:image/svg+xml;base64,aGk=' },
  })
  assert.equal(invalid.logo_data_url, '')

  const prompt = buildLocalPosterPrompt({
    ad: AD,
    profile: { ...PROFILE, logoDataUrl },
  })
  assert.match(prompt, /Brand logo: attach the uploaded business logo/)
})

test('local poster prompt includes exact copy, language and no-invention rules', () => {
  const prompt = buildLocalPosterPrompt({
    ad: AD,
    profile: PROFILE,
  })
  assert.match(prompt, /Light up every home/)
  assert.match(prompt, /Handmade soy candles/)
  assert.match(prompt, /Order the gift set/)
  assert.match(prompt, /Meera Candles/)
  assert.match(prompt, /Language for every visible word: mai/)
  assert.match(prompt, /Never invent offers, prices, awards or claims/)
  assert.match(prompt, /No watermarks/)
})

test('AI status normalizes routes and setup flags', () => {
  const status = normalizeAiStatus({
    treg_configured: true,
    supabase_configured: false,
    database_configured: true,
    image_model: 'reapi.image-gen.gemini-3-pro-image',
    image_retry_model: 'replicate.image-gen.nano-banana-2-1',
    image_retry_alt_model: 'replicate.image-gen.flux-schnell',
    image_max_cost_usd: '0.05',
    image_retry_max_cost_usd: '0.15',
    image_retry_alt_max_cost_usd: '0.05',
    media_bucket: 'autoad-media',
    message: 'AI poster generation is ready with Treg.',
  })
  assert.equal(status.tregConfigured, true)
  assert.equal(status.supabaseConfigured, false)
  assert.equal(status.databaseConfigured, true)
  assert.equal(status.imageModel, 'reapi.image-gen.gemini-3-pro-image')
  assert.equal(status.imageRetryModel, 'replicate.image-gen.nano-banana-2-1')
  assert.equal(status.imageRetryAltModel, 'replicate.image-gen.flux-schnell')
  assert.equal(status.imageMaxCostUsd, '0.05')
  assert.equal(status.imageRetryMaxCostUsd, '0.15')
  assert.equal(status.imageRetryAltMaxCostUsd, '0.05')
  assert.equal(status.mediaBucket, 'autoad-media')
})

test('requestAiPoster posts one JSON request and does not retry on failure', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  try {
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options })
      return new Response(JSON.stringify({ detail: 'Treg timed out.' }), {
        status: 504,
        headers: { 'content-type': 'application/json' },
      })
    }
    await assert.rejects(
      () => requestAiPoster({ headline: 'Test' }),
      (error) => error instanceof ApiError && error.status === 504,
    )
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, '/api/ai-poster')
    assert.equal(calls[0].options.method, 'POST')

    globalThis.fetch = async (url, options) => {
      calls.push({ url, options })
      return new Response(JSON.stringify({ ok: true, image_base64: 'aGk=' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    const result = await requestAiPoster({ headline: 'Test' })
    assert.equal(result.ok, true)
    assert.equal(calls.length, 2)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('requestBetaVideo sends media form data and returns the MP4 blob', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  try {
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options })
      return new Response(new Blob(['mp4-bytes'], { type: 'video/mp4' }), {
        status: 200,
        headers: { 'content-type': 'video/mp4' },
      })
    }
    const frame = new Blob(['png'], { type: 'image/png' })
    const audio = new Blob(['wav'], { type: 'audio/wav' })
    const blob = await requestBetaVideo({ frameBlob: frame, audioBlob: audio })
    assert.equal(blob instanceof Blob, true)
    assert.equal(await blob.text(), 'mp4-bytes')
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, '/api/beta-video')
    const form = calls[0].options.body
    assert.equal(form.get('frame') instanceof File, true)
    assert.equal(form.get('audio') instanceof File, true)

    await assert.rejects(() => requestBetaVideo({}), ApiError)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('requestLinkContext posts one trimmed URL and base64 decoding works', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  try {
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options })
      return new Response(
        JSON.stringify({ title: 'Meera Candles', description: 'Soy candles' }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )
    }
    const context = await requestLinkContext({ url: ' https://meera.example ' })
    assert.equal(context.title, 'Meera Candles')
    assert.equal(calls.length, 1)
    assert.deepEqual(JSON.parse(calls[0].options.body), {
      url: 'https://meera.example',
    })
  } finally {
    globalThis.fetch = originalFetch
  }

  const blob = base64ToBlob('aGk=', 'image/png')
  assert.equal(blob.type, 'image/png')
  assert.equal(await blob.text(), 'hi')
  assert.throws(() => base64ToBlob('', 'image/png'), ApiError)
})
