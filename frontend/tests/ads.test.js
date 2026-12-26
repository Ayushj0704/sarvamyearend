import test from 'node:test'
import assert from 'node:assert/strict'

import {
  buildAdContentBody,
  buildIdeasBody,
  parseAdContentResponse,
  parseIdeasResponse,
  requestVoiceover,
} from '../src/features/ads/api.js'
import { ApiError } from '../src/lib/api.js'
import {
  createProject,
  createSavedAd,
} from '../src/features/projects/model.js'

const PROFILE = {
  businessName: 'Meera Candles',
  products: 'Handmade soy candles, gift sets',
  prices: 'Gift set ₹499',
  tone: 'festive',
  language: 'hi',
}

function makeProjectWithAds() {
  const project = createProject(PROFILE, {
    id: 'prj_context',
    now: '2026-01-01T00:00:00.000Z',
  })

  const occasions = [
    ['oldest', '2026-01-02T00:00:00.000Z'],
    ['second', '2026-01-04T00:00:00.000Z'],
    ['third', '2026-01-03T00:00:00.000Z'],
    ['newest', '2026-01-05T00:00:00.000Z'],
  ]
  project.ads = occasions.map(([occasion, now]) =>
    createSavedAd(
      {
        occasion,
        idea: { title: `Idea ${occasion}`, reason: `Reason ${occasion}` },
        content: {
          instagramCaption: `Caption ${occasion}`,
          whatsappMessage: `Message ${occasion}`,
          videoScript: `Video ${occasion}`,
          voiceoverScript: `Voice ${occasion}`,
        },
        language: 'hi',
      },
      { id: `ad_${occasion}`, now },
    ),
  )
  return project
}

test('buildIdeasBody sends only profile and the latest three ads in API shape', () => {
  const project = makeProjectWithAds()
  const body = buildIdeasBody({
    project,
    occasion: '  New Year gifting  ',
  })

  assert.deepEqual(Object.keys(body).sort(), [
    'occasion',
    'profile',
    'recent_ads',
  ])
  assert.equal(body.occasion, 'New Year gifting')
  assert.deepEqual(body.profile, {
    business_name: 'Meera Candles',
    products: 'Handmade soy candles, gift sets',
    prices: 'Gift set ₹499',
    tone: 'festive',
    language: 'hi',
  })
  assert.deepEqual(
    body.recent_ads.map((ad) => ad.occasion),
    ['newest', 'second', 'third'],
  )
  assert.deepEqual(body.recent_ads[0], {
    occasion: 'newest',
    idea: { title: 'Idea newest', reason: 'Reason newest' },
    content: {
      instagram_caption: 'Caption newest',
      whatsapp_message: 'Message newest',
      video_script: 'Video newest',
      voiceover_script: 'Voice newest',
    },
    language: 'hi',
  })

  const serialized = JSON.stringify(body)
  assert.equal(serialized.includes('prj_context'), false)
  assert.equal(serialized.includes('ad_newest'), false)
  assert.equal(serialized.includes('createdAt'), false)
  assert.equal(serialized.includes('updatedAt'), false)
  assert.equal(serialized.includes('oldest'), false)
})

test('buildAdContentBody adds the chosen idea without changing the context contract', () => {
  const project = makeProjectWithAds()
  const body = buildAdContentBody({
    project,
    occasion: 'New Year gifting',
    idea: { title: '  A brighter start  ', reason: '  Fits the occasion.  ' },
  })

  assert.equal(body.occasion, 'New Year gifting')
  assert.deepEqual(body.idea, {
    title: 'A brighter start',
    reason: 'Fits the occasion.',
  })
  assert.equal(body.recent_ads.length, 3)
  assert.equal(body.recent_ads[0].occasion, 'newest')
  assert.equal(Object.keys(body.profile).includes('businessName'), false)
})

test('parseIdeasResponse trims and accepts three to five complete ideas', () => {
  for (const count of [3, 5]) {
    const ideas = Array.from({ length: count }, (_, index) => ({
      title: ` Idea ${index} `,
      reason: ' Reason ',
    }))
    assert.deepEqual(
      parseIdeasResponse({ different_project: false, ideas }),
      {
        differentProject: false,
        ideas: Array.from({ length: count }, (_, index) => ({
          title: `Idea ${index}`,
          reason: 'Reason',
        })),
      },
    )
  }
})

test('parseIdeasResponse returns a different-project result without ideas', () => {
  assert.deepEqual(
    parseIdeasResponse({ different_project: true, ideas: [] }),
    { differentProject: true, ideas: [] },
  )
  assert.deepEqual(
    parseIdeasResponse({
      different_project: true,
      ideas: [{ title: 'Should be ignored', reason: 'Other project.' }],
    }),
    { differentProject: true, ideas: [] },
  )
})

test('parseIdeasResponse rejects wrong count or incomplete ideas as ApiError', () => {
  const invalidPayloads = [
    null,
    {},
    { different_project: 'true', ideas: [] },
    { different_project: false, ideas: 'nope' },
    {
      different_project: false,
      ideas: [{ title: 'One', reason: 'r' }, { title: 'Two', reason: 'r' }],
    },
    {
      different_project: false,
      ideas: Array.from({ length: 6 }, (_, index) => ({
        title: `Idea ${index}`,
        reason: 'Reason',
      })),
    },
    {
      different_project: false,
      ideas: [
        { title: 'One', reason: 'Reason' },
        { title: 'Two', reason: '   ' },
        { title: 'Three', reason: 'Reason' },
      ],
    },
  ]

  for (const payload of invalidPayloads) {
    assert.throws(
      () => parseIdeasResponse(payload),
      (error) => error instanceof ApiError && error.status === 502,
    )
  }
})

test('parseAdContentResponse maps the four pieces to app fields', () => {
  const parsed = parseAdContentResponse({
    instagram_caption: '  Caption  ',
    whatsapp_message: ' Message ',
    video_script: ' 1. Scene\n2. Scene ',
    voiceover_script: ' Spoken script. ',
  })
  assert.deepEqual(parsed, {
    instagramCaption: 'Caption',
    whatsappMessage: 'Message',
    videoScript: '1. Scene\n2. Scene',
    voiceoverScript: 'Spoken script.',
  })
})

test('parseAdContentResponse rejects missing or blank pieces', () => {
  const valid = {
    instagram_caption: 'Caption',
    whatsapp_message: 'Message',
    video_script: 'Script',
    voiceover_script: 'Voice',
  }
  for (const payload of [
    null,
    { ...valid, video_script: '' },
    { ...valid, voiceover_script: undefined },
  ]) {
    assert.throws(
      () => parseAdContentResponse(payload),
      (error) => error instanceof ApiError && error.status === 502,
    )
  }
})

test('requestVoiceover returns the audio blob and never retries', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options })
    return new Response(new Blob(['RIFFaudio'], { type: 'audio/wav' }), {
      status: 200,
      headers: { 'content-type': 'audio/wav' },
    })
  }

  try {
    const blob = await requestVoiceover({
      script: 'Spoken script.',
      language: 'hi',
    })
    assert.equal(blob.size, 9)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, '/api/voiceover')
    assert.equal(calls[0].options.method, 'POST')
    assert.deepEqual(JSON.parse(calls[0].options.body), {
      script: 'Spoken script.',
      language: 'hi',
    })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('requestVoiceover reports empty audio without retrying', async () => {
  const originalFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = async () => {
    calls += 1
    return new Response(new Blob([], { type: 'audio/wav' }), {
      status: 200,
      headers: { 'content-type': 'audio/wav' },
    })
  }

  try {
    await assert.rejects(
      () => requestVoiceover({ script: 'Spoken script.', language: 'en' }),
      (error) =>
        error instanceof ApiError &&
        error.status === 502 &&
        error.message.includes('empty audio'),
    )
    assert.equal(calls, 1)
  } finally {
    globalThis.fetch = originalFetch
  }
})
