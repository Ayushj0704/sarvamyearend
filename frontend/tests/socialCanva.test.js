import test from 'node:test'
import assert from 'node:assert/strict'

import {
  buildIdeasBody,
  requestSocialPreview,
} from '../src/features/ads/api.js'
import {
  buildCanvaPosterSpec,
  buildCanvaVideoSpec,
  disconnectCanva,
  requestCanvaPosterImport,
  requestCanvaStatus,
  requestCanvaVideoImport,
  startCanvaConnect,
} from '../src/features/ads/canvaApi.js'
import { ApiError } from '../src/lib/api.js'
import {
  createEmptySocialInsights,
  createProject,
  isSocialInsightFilled,
  isSocialInsightStale,
  normalizeProfile,
  normalizeSocialInsights,
  socialInsightSourceLabel,
  validateProfile,
} from '../src/features/projects/model.js'

const AD = {
  occasion: 'New Year gifting',
  language: 'hi',
  idea: { title: 'Gift the glow', reason: 'Fits New Year gifting.' },
  creativeDirection: {
    headline: 'Light up the year',
    subheadline: 'Handmade soy candles in glass jars',
    cta: 'Explore the gift set',
    palette: 'amber',
    posterLayout: 'frame',
    videoScenes: [
      { kicker: 'Gift', text: 'A warm New Year gift' },
      { kicker: 'Detail', text: 'Jasmine soy wax in glass' },
      { kicker: 'Closing', text: 'Explore the gift set' },
    ],
  },
}

const PROFILE = {
  businessName: 'Meera Candles',
  products: 'Handmade soy candles',
  prices: '',
  tone: 'friendly',
  language: 'en',
}

test('social insight defaults are fixed and normalized in platform order', () => {
  const empty = createEmptySocialInsights()
  assert.deepEqual(
    empty.map((item) => item.platform),
    ['instagram', 'linkedin', 'x', 'tiktok'],
  )
  assert.ok(empty.every((item) => item.source === 'manual'))
  assert.ok(empty.every((item) => item.summary === ''))
  assert.ok(empty.every((item) => !isSocialInsightFilled(item)))

  const normalized = normalizeSocialInsights([
    {
      platform: 'TIKTOK',
      summary: '  Short recipe videos for busy parents.  ',
      source: 'oauth',
      profile_url: 'https://www.tiktok.com/@meera',
      handle: '@meera',
      fetched_at: '2026-01-01T00:00:00Z',
      expires_at: '2026-01-08T00:00:00Z',
    },
    {
      platform: 'instagram',
      summary: 'Home bakers in Pune ask about gift wrapping.',
      source: 'blocked_platform_fallback',
      profileUrl: 'https://instagram.com/meeracandles',
    },
    { platform: 'instagram', summary: 'Duplicate should be ignored.' },
    { platform: 'facebook', summary: 'Unsupported platform.' },
    { platform: 'x', summary: 'Unknown source.', source: 'scraped' },
  ])
  assert.deepEqual(
    normalized.map((item) => item.platform),
    ['instagram', 'linkedin', 'x', 'tiktok'],
  )
  const instagram = normalized[0]
  assert.equal(instagram.summary, 'Home bakers in Pune ask about gift wrapping.')
  assert.equal(instagram.source, 'blocked_platform_fallback')
  assert.equal(instagram.profileUrl, 'https://instagram.com/meeracandles')
  assert.equal(normalized[1].summary, '')
  assert.equal(normalized[2].source, 'manual')
  const tiktok = normalized[3]
  assert.equal(tiktok.handle, '@meera')
  assert.equal(tiktok.profileUrl, 'https://www.tiktok.com/@meera')
  assert.equal(tiktok.source, 'oauth')
  assert.equal(tiktok.fetchedAt, '2026-01-01T00:00:00.000Z')
  assert.equal(tiktok.expiresAt, '2026-01-08T00:00:00.000Z')
  assert.equal(socialInsightSourceLabel(tiktok), 'Official platform OAuth')
  assert.equal(socialInsightSourceLabel(normalized[2]), 'Manual entry')
})

test('social insight freshness and profile validation handle manual fallbacks', () => {
  const insight = normalizeSocialInsights([
    {
      platform: 'linkedin',
      summary: 'Wellness studio for new parents.',
      source: 'manual',
      fetchedAt: '2026-01-01T00:00:00.000Z',
      expiresAt: '2026-01-08T00:00:00.000Z',
    },
  ])[1]
  assert.equal(isSocialInsightFilled(insight), true)
  assert.equal(isSocialInsightStale(insight, Date.parse('2026-01-07T00:00:00Z')), false)
  assert.equal(isSocialInsightStale(insight, Date.parse('2026-01-08T00:00:00Z')), true)

  const profile = normalizeProfile({
    ...PROFILE,
    socialInsights: [insight],
  })
  assert.equal(profile.socialInsights[1].summary, 'Wellness studio for new parents.')

  const valid = validateProfile({ ...PROFILE, socialInsights: [insight] })
  assert.equal(valid.valid, true)
  assert.equal(valid.profile.socialInsights[1].source, 'manual')

  const badUrl = validateProfile({
    ...PROFILE,
    socialInsights: [
      {
        platform: 'instagram',
        profileUrl: 'instagram.com/meeracandles',
        summary: 'Manual notes.',
      },
    ],
  })
  assert.equal(badUrl.valid, false)
  assert.match(badUrl.errors.socialInsights, /http/)
})

test('ad API payload sends saved social insights with provenance', () => {
  const insights = normalizeSocialInsights([
    {
      platform: 'instagram',
      handle: 'meeracandles',
      profileUrl: 'https://instagram.com/meeracandles',
      summary: 'Home bakers in Pune ask about gift wrapping.',
      source: 'blocked_platform_fallback',
      fetchedAt: '2026-01-01T00:00:00Z',
      expiresAt: '2026-01-08T00:00:00Z',
    },
    { platform: 'linkedin', handle: '', profileUrl: '', summary: '' },
  ])
  const project = createProject(
    { ...PROFILE, socialInsights: insights },
    { id: 'prj_social', now: '2026-01-02T00:00:00.000Z' },
  )
  const body = buildIdeasBody({ project, occasion: 'New Year gifting' })
  assert.deepEqual(body.profile.social_insights, [
    {
      platform: 'instagram',
      handle: 'meeracandles',
      profile_url: 'https://instagram.com/meeracandles',
      summary: 'Home bakers in Pune ask about gift wrapping.',
      source: 'blocked_platform_fallback',
      fetched_at: '2026-01-01T00:00:00.000Z',
      expires_at: '2026-01-08T00:00:00.000Z',
    },
  ])
})

test('requestSocialPreview posts one safe preview request and reports API errors', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  try {
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options })
      return new Response(
        JSON.stringify({
          platform: 'instagram',
          status: 'manual',
          blocked: true,
          fallback_used: true,
          cache: 'miss',
          message: 'Saved as manual.',
          insight: { summary: 'Owner notes.' },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )
    }
    const data = await requestSocialPreview({
      platform: 'instagram',
      url: '  https://instagram.com/meeracandles  ',
      manualText: '  Owner notes.  ',
    })
    assert.equal(data.status, 'manual')
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, '/api/social-preview')
    assert.equal(calls[0].options.method, 'POST')
    assert.deepEqual(JSON.parse(calls[0].options.body), {
      platform: 'instagram',
      url: 'https://instagram.com/meeracandles',
      manual_text: 'Owner notes.',
    })

    let attempts = 0
    globalThis.fetch = async () => {
      attempts += 1
      return new Response(JSON.stringify({ detail: 'Too many checks.' }), {
        status: 429,
        headers: { 'content-type': 'application/json' },
      })
    }
    await assert.rejects(
      () => requestSocialPreview({ platform: 'x', manualText: 'Notes.' }),
      (error) =>
        error instanceof ApiError &&
        error.status === 429 &&
        error.message === 'Too many checks.',
    )
    assert.equal(attempts, 1)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('Canva specs carry grounded text and selected layout', () => {
  const poster = buildCanvaPosterSpec({
    ad: AD,
    profile: PROFILE,
    templateId: 'split',
  })
  assert.equal(poster.layout, 'split')
  assert.equal(poster.palette, 'amber')
  assert.equal(poster.language, 'hi')
  assert.equal(poster.business_name, 'Meera Candles')
  assert.equal(poster.headline, 'Light up the year')
  assert.equal(poster.subheadline, 'Handmade soy candles in glass jars')
  assert.equal(poster.cta, 'Explore the gift set')
  assert.match(poster.title, /Meera Candles - New Year gifting - poster/)

  const video = buildCanvaVideoSpec({ ad: AD, profile: PROFILE })
  assert.deepEqual(video.fields, {
    headline: 'Light up the year',
    subheadline: 'Handmade soy candles in glass jars',
    cta: 'Explore the gift set',
    business_name: 'Meera Candles',
    occasion: 'New Year gifting',
  })
  assert.match(video.title, /Meera Candles - New Year gifting - video/)

  const fallback = buildCanvaVideoSpec({
    ad: { occasion: 'Launch', idea: { title: 'Fresh start' } },
    profile: { businessName: 'Meera' },
  })
  assert.equal(fallback.fields.headline, 'Fresh start')
  assert.equal(fallback.fields.occasion, 'Launch')
})

test('Canva API helpers call the expected routes and multipart shapes', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  try {
    globalThis.fetch = async (url, options) => {
      calls.push({ url, options })
      if (url === '/api/canva/status') {
        return new Response(
          JSON.stringify({
            configured: true,
            connected: true,
            expired: false,
            video_template_configured: true,
            message: 'Connected.',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
      if (url === '/api/canva/oauth/start') {
        return new Response(
          JSON.stringify({
            authorize_url: 'https://www.canva.com/api/oauth/authorize',
            start_url: 'https://app.example/api/canva/oauth/start?return_to=%2Fprojects',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
      if (url === '/api/canva/disconnect') {
        return new Response(JSON.stringify({ connected: false }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      if (url === '/api/canva/import/poster') {
        return new Response(
          JSON.stringify({
            method: 'layered_pptx',
            edit_url: 'https://www.canva.com/design/d1/edit',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
      return new Response(
        JSON.stringify({
          method: 'video_asset_fallback',
          fallback: true,
          edit_url: '',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )
    }

    const status = await requestCanvaStatus()
    assert.equal(status.video_template_configured, true)
    assert.equal(calls[0].url, '/api/canva/status')
    assert.equal(calls[0].options.method, 'GET')
    assert.equal(calls[0].options.cache, 'no-store')

    const connect = await startCanvaConnect({ returnTo: '/projects/p1/ads/a1' })
    assert.match(connect.authorize_url, /canva\.com/)
    assert.match(connect.start_url, /\/api\/canva\/oauth\/start/)
    assert.equal(calls[1].url, '/api/canva/oauth/start')
    assert.equal(calls[1].options.method, 'POST')
    assert.deepEqual(JSON.parse(calls[1].options.body), {
      return_to: '/projects/p1/ads/a1',
    })

    const disconnect = await disconnectCanva()
    assert.equal(disconnect.connected, false)
    assert.equal(calls[2].url, '/api/canva/disconnect')

    const pngBlob = new Blob(['png'], { type: 'image/png' })
    const photoFile = new File(['photo'], 'product.png', { type: 'image/png' })
    const posterResult = await requestCanvaPosterImport({
      pngBlob,
      photoBlob: photoFile,
      spec: { title: 'Poster', layout: 'frame' },
    })
    assert.equal(posterResult.method, 'layered_pptx')
    assert.equal(calls[3].url, '/api/canva/import/poster')
    const posterForm = calls[3].options.body
    assert.equal(posterForm instanceof FormData, true)
    assert.equal(posterForm.get('png').name, 'poster.png')
    assert.equal(posterForm.get('photo').name, 'product.png')
    assert.deepEqual(JSON.parse(posterForm.get('spec')), {
      title: 'Poster',
      layout: 'frame',
    })

    const videoBlob = new Blob(['mp4'], { type: 'video/mp4' })
    const videoResult = await requestCanvaVideoImport({
      videoBlob,
      spec: { title: 'Video', fields: { headline: 'Hello' } },
    })
    assert.equal(videoResult.fallback, true)
    assert.equal(calls[4].url, '/api/canva/import/video')
    const videoForm = calls[4].options.body
    assert.equal(videoForm instanceof FormData, true)
    assert.equal(videoForm.get('video').name, 'video.mp4')
    assert.deepEqual(JSON.parse(videoForm.get('spec')), {
      title: 'Video',
      fields: { headline: 'Hello' },
    })

    await assert.rejects(
      () => requestCanvaPosterImport({ spec: {} }),
      (error) => error instanceof ApiError && error.status === 400,
    )
    await assert.rejects(
      () => requestCanvaVideoImport({ spec: {} }),
      (error) => error instanceof ApiError && error.status === 400,
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})
