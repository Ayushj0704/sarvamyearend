import test from 'node:test'
import assert from 'node:assert/strict'

import {
  buildAdContentBody,
  buildAdRevisionBody,
  buildIdeasBody,
  parseAdContentResponse,
  parseIdeasResponse,
  requestAdRevision,
  requestLinkPreview,
  requestVideoAd,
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
    product_link: '',
    product_insights: '',
    social_links: {
      instagram: '',
      facebook: '',
      x: '',
      youtube: '',
      website: '',
    },
    social_insights: [],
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

test('buildIdeasBody adds use_idea_notes only when the optional playbook is on', () => {
  const project = makeProjectWithAds()
  const off = buildIdeasBody({ project, occasion: 'New Year gifting' })
  assert.equal('use_idea_notes' in off, false)

  const on = buildIdeasBody({
    project,
    occasion: 'New Year gifting',
    useIdeaNotes: true,
  })
  assert.equal(on.use_idea_notes, true)
  assert.equal(on.occasion, 'New Year gifting')
  assert.equal(on.profile.business_name, 'Meera Candles')
  assert.equal(on.recent_ads.length, 3)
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

test('buildAdRevisionBody sends the current ad and at most two other recent ads', () => {
  const project = makeProjectWithAds()
  const currentAd = project.ads.find((ad) => ad.id === 'ad_second')
  const body = buildAdRevisionBody({
    project,
    ad: currentAd,
    changeRequest: '  Make the caption shorter.  ',
  })

  assert.deepEqual(Object.keys(body).sort(), [
    'change_request',
    'current_ad',
    'profile',
    'recent_ads',
  ])
  assert.equal(body.change_request, 'Make the caption shorter.')
  assert.deepEqual(body.current_ad, {
    occasion: 'second',
    idea: { title: 'Idea second', reason: 'Reason second' },
    content: {
      instagram_caption: 'Caption second',
      whatsapp_message: 'Message second',
      video_script: 'Video second',
      voiceover_script: 'Voice second',
    },
    language: 'hi',
  })
  assert.equal(body.recent_ads.length, 2)
  assert.deepEqual(
    body.recent_ads.map((ad) => ad.occasion),
    ['newest', 'third'],
  )
  assert.equal(
    body.recent_ads.some((ad) => ad.occasion === 'second'),
    false,
  )
  assert.equal(body.recent_ads.length + 1 <= 3, true)

  const serialized = JSON.stringify(body)
  assert.equal(serialized.includes('prj_context'), false)
  assert.equal(serialized.includes('ad_second'), false)
  assert.equal(serialized.includes('createdAt'), false)
  assert.equal(serialized.includes('updatedAt'), false)
})

test('buildAdRevisionBody keeps an older current ad plus the latest two style ads', () => {
  const project = makeProjectWithAds()
  const currentAd = project.ads.find((ad) => ad.id === 'ad_oldest')
  const body = buildAdRevisionBody({
    project,
    ad: currentAd,
    changeRequest: 'Add a festive greeting.',
  })

  assert.equal(body.current_ad.occasion, 'oldest')
  assert.deepEqual(
    body.recent_ads.map((ad) => ad.occasion),
    ['newest', 'second'],
  )
  assert.equal(body.recent_ads.length + 1, 3)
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

test('requestAdRevision makes one API call and parses the revised content', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options })
    return new Response(
      JSON.stringify({
        instagram_caption: '  Shorter caption  ',
        whatsapp_message: ' Friendly message ',
        video_script: ' 1. New scene ',
        voiceover_script: ' New voiceover ',
      }),
      {
        status: 200,
        headers: { 'content-type': 'application/json' },
      },
    )
  }

  try {
    const project = makeProjectWithAds()
    const currentAd = project.ads.find((ad) => ad.id === 'ad_second')
    const revised = await requestAdRevision({
      project,
      ad: currentAd,
      changeRequest: '  Make the caption shorter.  ',
    })

    assert.deepEqual(revised, {
      instagramCaption: 'Shorter caption',
      whatsappMessage: 'Friendly message',
      videoScript: '1. New scene',
      voiceoverScript: 'New voiceover',
    })
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, '/api/revise-ad')
    assert.equal(calls[0].options.method, 'POST')
    const body = JSON.parse(calls[0].options.body)
    assert.equal(body.change_request, 'Make the caption shorter.')
    assert.equal(body.current_ad.occasion, 'second')
    assert.equal(body.recent_ads.length, 2)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('requestAdRevision reports server errors without retrying', async () => {
  const originalFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = async () => {
    calls += 1
    return new Response(
      JSON.stringify({ detail: 'Sarvam rate limit reached. Please wait a few seconds and try again.' }),
      {
        status: 429,
        headers: { 'content-type': 'application/json' },
      },
    )
  }

  try {
    const project = makeProjectWithAds()
    await assert.rejects(
      () =>
        requestAdRevision({
          project,
          ad: project.ads[0],
          changeRequest: 'Make it shorter.',
        }),
      (error) =>
        error instanceof ApiError &&
        error.status === 429 &&
        error.message.includes('rate limit'),
    )
    assert.equal(calls, 1)
  } finally {
    globalThis.fetch = originalFetch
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

test('requestVideoAd uploads photo, overlay and optional audio in one POST', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options })
    return new Response(new Blob(['mp4-bytes'], { type: 'video/mp4' }), {
      status: 200,
      headers: { 'content-type': 'video/mp4' },
    })
  }

  try {
    const photo = new File(['photo-bytes'], 'product.png', { type: 'image/png' })
    const overlayBlob = new Blob(['overlay-bytes'], { type: 'image/png' })
    const audioBlob = new Blob(['audio-bytes'], { type: 'audio/wav' })
    const blob = await requestVideoAd({ photo, overlayBlob, audioBlob })

    assert.equal(blob.size, 9)
    assert.equal(blob.type, 'video/mp4')
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, '/api/video-ad')
    assert.equal(calls[0].options.method, 'POST')
    const form = calls[0].options.body
    assert.equal(form instanceof FormData, true)
    assert.equal(form.get('photo').name, 'product.png')
    assert.equal(form.get('photo').type, 'image/png')
    assert.equal(form.get('overlay').name, 'overlay.png')
    assert.equal(form.get('audio').name, 'voiceover.wav')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('requestVideoAd sends only the photo when optional parts are missing', async () => {
  const originalFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = async () => {
    calls += 1
    return new Response(new Blob(['mp4'], { type: 'video/mp4' }), {
      status: 200,
      headers: { 'content-type': 'video/mp4' },
    })
  }

  try {
    await requestVideoAd({
      photo: new File(['photo'], 'product.jpg', { type: 'image/jpeg' }),
    })
    assert.equal(calls, 1)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('requestVideoAd reports server errors without retrying', async () => {
  const originalFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = async () => {
    calls += 1
    return new Response(
      JSON.stringify({ detail: 'Could not create the video ad from that photo or audio.' }),
      { status: 422, headers: { 'content-type': 'application/json' } },
    )
  }

  try {
    await assert.rejects(
      () =>
        requestVideoAd({
          photo: new File(['photo'], 'product.png', { type: 'image/png' }),
        }),
      (error) =>
        error instanceof ApiError &&
        error.status === 422 &&
        error.message.includes('Could not create the video ad'),
    )
    assert.equal(calls, 1)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('parseAdContentResponse maps grounded creative direction and repairs choices', () => {
  const parsed = parseAdContentResponse({
    instagram_caption: 'Caption',
    whatsapp_message: 'Message',
    video_script: 'Script',
    voiceover_script: 'Voice',
    creative_direction: {
      headline: '  Light up the year  ',
      subheadline: '  Handmade candles  ',
      cta: '  Explore the gift set  ',
      palette: 'unknown',
      poster_layout: 'unknown',
      video_scenes: [
        { kicker: ' 01 ', text: ' First beat ' },
        { kicker: ' 02 ', text: ' Second beat ' },
        { kicker: ' 03 ', text: ' Third beat ' },
        { kicker: ' 04 ', text: ' Extra beat ' },
        { kicker: ' 05 ', text: ' Dropped beat ' },
      ],
    },
  })

  assert.equal(parsed.creativeDirection.headline, 'Light up the year')
  assert.equal(parsed.creativeDirection.subheadline, 'Handmade candles')
  assert.equal(parsed.creativeDirection.cta, 'Explore the gift set')
  assert.equal(parsed.creativeDirection.palette, 'cobalt')
  assert.equal(parsed.creativeDirection.posterLayout, 'poster')
  assert.equal(parsed.creativeDirection.videoScenes.length, 4)
  assert.deepEqual(parsed.creativeDirection.videoScenes[0], {
    kicker: '01',
    text: 'First beat',
  })
})

test('parseAdContentResponse drops creative direction with fewer than three scenes', () => {
  const parsed = parseAdContentResponse({
    instagram_caption: 'Caption',
    whatsapp_message: 'Message',
    video_script: 'Script',
    voiceover_script: 'Voice',
    creative_direction: {
      headline: 'Headline',
      video_scenes: [
        { kicker: '01', text: 'First beat' },
        { kicker: '02', text: 'Second beat' },
      ],
    },
  })
  assert.equal(parsed.creativeDirection, undefined)
})

test('requestVideoAd uploads multiple scenes as repeated overlays fields', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options })
    return new Response(new Blob(['mp4-bytes'], { type: 'video/mp4' }), {
      status: 200,
      headers: { 'content-type': 'video/mp4' },
    })
  }

  try {
    const blob = await requestVideoAd({
      photo: new File(['photo'], 'product.png', { type: 'image/png' }),
      overlayBlobs: [
        new Blob(['scene-1'], { type: 'image/png' }),
        new Blob(['scene-2'], { type: 'image/png' }),
        new Blob(['scene-3'], { type: 'image/png' }),
      ],
      audioBlob: new Blob(['audio'], { type: 'audio/wav' }),
    })
    assert.equal(blob.size, 9)
    const sent = calls[0].options.body
    assert.equal(sent instanceof FormData, true)
    assert.equal(sent.getAll('overlays').length, 3)
    assert.equal(sent.get('overlay'), null)
    assert.equal(sent.get('overlays').name, 'overlay-1.png')
    assert.equal(sent.get('audio').name, 'voiceover.wav')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('requestLinkPreview posts the link once without retrying', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options })
    return new Response(
      JSON.stringify({
        url: 'https://shop.example/candles',
        title: 'Jasmine candle',
        description: 'Handmade soy candle.',
        site_name: 'Shop',
        image_url: '',
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )
  }

  try {
    const preview = await requestLinkPreview({
      url: '  https://shop.example/candles  ',
    })
    assert.equal(preview.title, 'Jasmine candle')
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, '/api/link-preview')
    assert.deepEqual(JSON.parse(calls[0].options.body), {
      url: 'https://shop.example/candles',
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
