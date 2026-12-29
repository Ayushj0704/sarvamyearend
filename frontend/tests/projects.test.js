import test from 'node:test'
import assert from 'node:assert/strict'

import {
  DATA_VERSION,
  LANGUAGES,
  PROMPT_HISTORY_LIMIT,
  buildPromptContext,
  createEmptyProfile,
  createEmptySocialInsights,
  createEmptyStore,
  createProject,
  createSavedAd,
  getLanguageLabel,
  normalizeCreativeDirection,
  normalizeStore,
  supportsVoiceover,
  validateProfile,
} from '../src/features/projects/model.js'
import {
  STORAGE_KEY,
  STORAGE_MESSAGES,
  loadStore,
  saveStore,
} from '../src/features/projects/storage.js'
import {
  LOGO_DATA_URL_LIMIT,
  fitLogoDimensions,
  isValidLogoDataUrl,
  logoFileError,
  normalizeLogoDataUrl,
} from '../src/features/projects/logo.js'

const VALID_PROFILE = {
  businessName: '  Meera Candles ',
  products: 'Handmade soy candles, gift sets',
  prices: 'Gift set ₹499',
  tone: 'friendly',
  language: 'en',
}

const VALID_AD = {
  occasion: 'New Year',
  idea: {
    title: 'A brighter start',
    reason: 'New Year is a natural gifting moment for candles.',
  },
  content: {
    instagramCaption: 'Light up the new year with handmade candles.',
    whatsappMessage: 'Planning a New Year gift? Our candle sets are ready to order.',
    videoScript: 'Show the candle being lit. End on the gift set.',
    voiceoverScript: 'Light up the new year with handmade candles.',
  },
  language: 'en',
}

function makeAd(occasion, timestamp) {
  return createSavedAd(
    { ...VALID_AD, occasion },
    { id: `ad_${occasion}`, now: timestamp },
  )
}

function makeStore() {
  const project = createProject(VALID_PROFILE, {
    id: 'prj_1',
    now: '2026-01-01T10:00:00.000Z',
  })
  project.ads = [
    makeAd('Diwali', '2026-01-02T10:00:00.000Z'),
    makeAd('Christmas', '2026-01-03T10:00:00.000Z'),
  ]
  return {
    version: DATA_VERSION,
    projects: [project],
  }
}

function createFakeStorage(initialValue) {
  const items = new Map()
  if (initialValue !== undefined) items.set(STORAGE_KEY, initialValue)

  return {
    items,
    getItem(key) {
      return items.has(key) ? items.get(key) : null
    },
    setItem(key, value) {
      items.set(key, String(value))
    },
  }
}

test('profile defaults and strict validation', () => {
  assert.deepEqual(createEmptyProfile(), {
    businessName: '',
    products: '',
    prices: '',
    tone: 'friendly',
    language: 'en',
    productLink: '',
    productInsights: '',
    socialLinks: {
      instagram: '',
      facebook: '',
      x: '',
      youtube: '',
      website: '',
    },
    socialInsights: createEmptySocialInsights(),
  })

  const empty = validateProfile({})
  assert.equal(empty.valid, false)
  assert.equal(empty.profile, null)
  assert.ok(empty.errors.businessName)
  assert.ok(empty.errors.products)
  assert.ok(empty.errors.tone)
  assert.ok(empty.errors.language)
  assert.equal(empty.errors.prices, undefined)

  const badChoices = validateProfile({
    businessName: 'Meera',
    products: 'Candles',
    prices: '',
    tone: 'loud',
    language: 'fr',
  })
  assert.equal(badChoices.valid, false)
  assert.ok(badChoices.errors.tone)
  assert.ok(badChoices.errors.language)

  const tooLong = validateProfile({
    ...VALID_PROFILE,
    businessName: 'x'.repeat(2001),
    prices: 'p'.repeat(10001),
  })
  assert.equal(tooLong.valid, false)
  assert.ok(tooLong.errors.businessName)
  assert.ok(tooLong.errors.prices)

  const valid = validateProfile(VALID_PROFILE)
  assert.equal(valid.valid, true)
  assert.deepEqual(valid.profile, {
    businessName: 'Meera Candles',
    products: 'Handmade soy candles, gift sets',
    prices: 'Gift set ₹499',
    tone: 'friendly',
    language: 'en',
    productLink: '',
    productInsights: '',
    socialLinks: {
      instagram: '',
      facebook: '',
      x: '',
      youtube: '',
      website: '',
    },
    socialInsights: createEmptySocialInsights(),
  })
})

test('project profile stores a validated optional logo and drops invalid ones', () => {
  const logoDataUrl = 'data:image/png;base64,aGk='
  const valid = validateProfile({ ...VALID_PROFILE, logoDataUrl: ` ${logoDataUrl} ` })
  assert.equal(valid.valid, true)
  assert.equal(valid.profile.logoDataUrl, logoDataUrl)

  const invalid = validateProfile({
    ...VALID_PROFILE,
    logoDataUrl: 'data:image/svg+xml;base64,PHN2Zz4=',
  })
  assert.equal(invalid.valid, false)
  assert.match(invalid.errors.logoDataUrl, /PNG, JPG or WebP/)

  const project = createProject(
    { ...VALID_PROFILE, logoDataUrl },
    { id: 'prj_logo', now: '2026-02-01T09:30:00.000Z' },
  )
  const saved = normalizeStore(
    { version: DATA_VERSION, projects: [project] },
    { now: '2026-06-01T00:00:00.000Z' },
  )
  assert.equal(saved.changed, false)
  assert.equal(saved.store.projects[0].profile.logoDataUrl, logoDataUrl)

  const damaged = {
    version: DATA_VERSION,
    projects: [
      {
        ...project,
        profile: { ...project.profile, logoDataUrl: 'data:image/svg+xml;base64,PHN2Zz4=' },
      },
    ],
  }
  const repaired = normalizeStore(damaged, { now: '2026-06-01T00:00:00.000Z' })
  assert.equal(repaired.changed, true)
  assert.equal('logoDataUrl' in repaired.store.projects[0].profile, false)
})

test('logo helpers validate compact image data URLs and file limits', () => {
  const valid = 'data:image/webp;base64,aGk='
  assert.equal(isValidLogoDataUrl(valid), true)
  assert.equal(isValidLogoDataUrl('data:image/svg+xml;base64,aGk='), false)
  assert.equal(
    isValidLogoDataUrl(`data:image/png;base64,${'a'.repeat(LOGO_DATA_URL_LIMIT)}`),
    false,
  )
  assert.equal(normalizeLogoDataUrl(`  ${valid}  `), valid)
  assert.equal(normalizeLogoDataUrl('not-a-logo'), '')
  assert.deepEqual(fitLogoDimensions(1024, 512, 512), {
    width: 512,
    height: 256,
  })
  assert.deepEqual(fitLogoDimensions(100, 50, 512), {
    width: 100,
    height: 50,
  })
  assert.equal(fitLogoDimensions(0, 100, 512), null)
  assert.match(
    logoFileError({ type: 'image/svg+xml', size: 100 }),
    /PNG, JPG or WebP/,
  )
  assert.match(
    logoFileError({ type: 'image/png', size: 6 * 1024 * 1024 }),
    /under 5 MB/,
  )
  assert.equal(logoFileError({ type: 'image/jpeg', size: 2048 }), '')
})

test('supported languages cover English, Hindi and the other Sarvam languages', () => {
  assert.deepEqual(
    LANGUAGES.map((item) => item.code),
    ['en', 'hi', 'bn', 'gu', 'kn', 'ml', 'mr', 'od', 'pa', 'ta', 'te', 'mai'],
  )
  assert.equal(getLanguageLabel('ta'), 'தமிழ்')
  const tamil = validateProfile({ ...VALID_PROFILE, language: 'ta' })
  assert.equal(tamil.valid, true)
  assert.equal(tamil.profile.language, 'ta')
})

test('createProject creates a clean project and rejects incomplete profiles', () => {
  const project = createProject(VALID_PROFILE, {
    id: 'prj_test',
    now: '2026-02-01T09:30:00.000Z',
  })

  assert.deepEqual(project, {
    id: 'prj_test',
    createdAt: '2026-02-01T09:30:00.000Z',
    updatedAt: '2026-02-01T09:30:00.000Z',
    profile: {
      businessName: 'Meera Candles',
      products: 'Handmade soy candles, gift sets',
      prices: 'Gift set ₹499',
      tone: 'friendly',
      language: 'en',
      productLink: '',
      productInsights: '',
      socialLinks: {
        instagram: '',
        facebook: '',
        x: '',
        youtube: '',
        website: '',
      },
      socialInsights: createEmptySocialInsights(),
    },
    ads: [],
  })

  assert.throws(
    () => createProject({ businessName: 'Only a name' }),
    (error) =>
      error.name === 'ProfileValidationError' &&
      Boolean(error.errors.products),
  )
})

test('createSavedAd creates a finalised ad and rejects empty records', () => {
  const ad = createSavedAd(
    { ...VALID_AD, occasion: '  New Year  ' },
    { id: 'ad_test', now: '2026-02-02T09:30:00.000Z' },
  )

  assert.deepEqual(ad, {
    id: 'ad_test',
    createdAt: '2026-02-02T09:30:00.000Z',
    updatedAt: '2026-02-02T09:30:00.000Z',
    occasion: 'New Year',
    idea: VALID_AD.idea,
    content: VALID_AD.content,
    language: 'en',
    creativeDirection: null,
  })

  assert.throws(() => createSavedAd({ content: VALID_AD.content }))
  assert.throws(() => createSavedAd({ occasion: 'New Year', content: {} }))
})

test('normalizeStore leaves a valid store unchanged', () => {
  const store = makeStore()
  const result = normalizeStore(store, {
    now: '2026-06-01T00:00:00.000Z',
  })
  assert.ok(result)
  assert.equal(result.changed, false)
  assert.deepEqual(result.store, store)
})

test('normalizeStore repairs damaged data and skips unusable records', () => {
  const now = '2026-06-01T00:00:00.000Z'
  const store = {
    version: DATA_VERSION,
    projects: [
      {
        id: 'prj_good',
        profile: {
          businessName: '  Meera Candles  ',
          products: 'Candles',
          prices: 499,
          tone: 'unknown-tone',
          language: 'fr',
        },
        ads: [
          { ...VALID_AD, id: 'ad_keep' },
          { ...VALID_AD, id: 'ad_keep' },
          { ...VALID_AD, id: 'ad_empty', content: {} },
          { ...VALID_AD, occasion: '' },
          'not an ad',
        ],
      },
      { id: 'prj_good', profile: VALID_PROFILE },
      { id: 'prj_incomplete', profile: { businessName: 'No products' } },
      null,
      {
        id: 'prj_two',
        createdAt: 'not-a-date',
        updatedAt: 'not-a-date',
        profile: { ...VALID_PROFILE, language: 'hi' },
        ads: 'not an array',
      },
    ],
  }

  const result = normalizeStore(store, { now })
  assert.ok(result)
  assert.equal(result.changed, true)
  assert.equal(result.store.version, DATA_VERSION)
  assert.equal(result.store.projects.length, 2)

  const [first, second] = result.store.projects
  assert.equal(first.id, 'prj_good')
  assert.equal(first.profile.businessName, 'Meera Candles')
  assert.equal(first.profile.prices, '')
  assert.equal(first.profile.tone, 'friendly')
  assert.equal(first.profile.language, 'en')
  assert.equal(first.createdAt, now)
  assert.equal(first.updatedAt, now)
  assert.deepEqual(
    first.ads.map((ad) => ad.id),
    ['ad_keep'],
  )
  assert.equal(first.ads[0].createdAt, now)

  assert.equal(second.id, 'prj_two')
  assert.equal(second.profile.language, 'hi')
  assert.deepEqual(second.ads, [])
})

test('normalizeStore rejects wrong versions and unusable root values', () => {
  const now = '2026-06-01T00:00:00.000Z'
  assert.equal(normalizeStore(null, { now }), null)
  assert.equal(normalizeStore([], { now }), null)
  assert.equal(normalizeStore({ version: 99, projects: [] }, { now }), null)
  assert.equal(normalizeStore({ version: DATA_VERSION }, { now }), null)

  const empty = normalizeStore(
    { version: DATA_VERSION, projects: [] },
    { now },
  )
  assert.deepEqual(empty, {
    store: { version: DATA_VERSION, projects: [] },
    changed: false,
  })
})

test('buildPromptContext sends only the profile and the last 3 finalised ads', () => {
  const project = createProject(VALID_PROFILE, {
    id: 'prj_1',
    now: '2026-01-01T00:00:00.000Z',
  })
  project.ads = [
    makeAd('oldest', '2026-01-02T00:00:00.000Z'),
    makeAd('third', '2026-01-03T00:00:00.000Z'),
    makeAd('second', '2026-01-04T00:00:00.000Z'),
    makeAd('old-middle', '2026-01-02T12:00:00.000Z'),
    makeAd('newest', '2026-01-05T00:00:00.000Z'),
  ]

  const context = buildPromptContext(project, 10)
  assert.equal(PROMPT_HISTORY_LIMIT, 3)
  assert.equal(context.recentAds.length, 3)
  assert.deepEqual(
    context.recentAds.map((ad) => ad.occasion),
    ['newest', 'second', 'third'],
  )
  assert.equal(context.profile.businessName, 'Meera Candles')
  assert.deepEqual(Object.keys(context).sort(), ['profile', 'recentAds'])

  const serialized = JSON.stringify(context)
  assert.equal(serialized.includes('prj_1'), false)
  assert.equal(serialized.includes('ad_newest'), false)
  assert.equal(serialized.includes('createdAt'), false)
  assert.equal(serialized.includes('updatedAt'), false)
  assert.equal(serialized.includes('oldest'), false)

  const two = buildPromptContext(project, 2)
  assert.deepEqual(
    two.recentAds.map((ad) => ad.occasion),
    ['newest', 'second'],
  )

  const none = buildPromptContext(project, 0)
  assert.deepEqual(none.recentAds, [])

  const emptyProject = createProject(VALID_PROFILE, { id: 'prj_empty' })
  assert.deepEqual(buildPromptContext(emptyProject).recentAds, [])
})

test('loadStore returns an empty store when nothing is saved', () => {
  const storage = createFakeStorage()
  const result = loadStore(storage)
  assert.equal(result.status, 'empty')
  assert.equal(result.message, '')
  assert.deepEqual(result.store, createEmptyStore())
})

test('saveStore and loadStore round-trip a valid store', () => {
  const storage = createFakeStorage()
  const store = makeStore()

  assert.deepEqual(saveStore(store, storage), { ok: true })
  assert.equal(storage.items.has(STORAGE_KEY), true)

  const loaded = loadStore(storage)
  assert.equal(loaded.status, 'ok')
  assert.equal(loaded.message, '')
  assert.deepEqual(loaded.store, store)
})

test('loadStore recovers from broken JSON and wrong-shaped data', () => {
  for (const raw of [
    '{not json',
    'null',
    '[]',
    JSON.stringify({ version: 99, projects: [] }),
    JSON.stringify({ version: DATA_VERSION, projects: 'nope' }),
  ]) {
    const result = loadStore(createFakeStorage(raw))
    assert.equal(result.status, 'recovered')
    assert.equal(result.message, STORAGE_MESSAGES.corrupt)
    assert.deepEqual(result.store, createEmptyStore())
  }
})

test('loadStore salvages usable data, persists repairs and avoids repeating banner', () => {
  const saved = makeStore()
  saved.projects[0].ads.push({
    ...VALID_AD,
    id: 'ad_broken',
    content: {},
  })
  saved.projects.push({ id: 'prj_broken' })

  const storage = createFakeStorage(JSON.stringify(saved))
  const result = loadStore(storage)
  assert.equal(result.status, 'recovered')
  assert.equal(result.message, STORAGE_MESSAGES.repaired)
  assert.equal(result.store.projects.length, 1)
  assert.equal(result.store.projects[0].ads.length, 2)
  assert.ok(result.store.projects[0].createdAt)

  // Subsequent loads should stay completely clean without showing the banner again.
  const second = loadStore(storage)
  assert.equal(second.status, 'ok')
  assert.equal(second.message, '')
})

test('loadStore silently migrates older schema profiles missing new optional fields', () => {
  const older = {
    version: DATA_VERSION,
    projects: [
      {
        id: 'prj_old',
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-01T10:00:00.000Z',
        profile: {
          businessName: 'Meera Candles',
          products: 'Handmade soy candles',
          prices: '₹499',
          tone: 'friendly',
          language: 'en',
        },
        ads: [
          {
            id: 'ad_old',
            createdAt: '2026-01-02T10:00:00.000Z',
            updatedAt: '2026-01-02T10:00:00.000Z',
            occasion: 'Diwali',
            idea: VALID_AD.idea,
            content: VALID_AD.content,
            language: 'en',
          },
        ],
      },
    ],
  }
  const storage = createFakeStorage(JSON.stringify(older))
  const loaded = loadStore(storage)
  assert.equal(loaded.status, 'ok')
  assert.equal(loaded.message, '')
  assert.equal(loaded.store.projects.length, 1)
  assert.equal(loaded.store.projects[0].ads.length, 1)
  // Persisted migrated shape stays clean on next load.
  assert.equal(loadStore(storage).status, 'ok')
})

test('storage unavailability never throws', () => {
  const store = makeStore()

  assert.deepEqual(loadStore(null).store, createEmptyStore())
  assert.equal(loadStore(null).status, 'unavailable')
  assert.equal(loadStore(null).message, STORAGE_MESSAGES.unavailable)

  const saveResult = saveStore(store, null)
  assert.equal(saveResult.ok, false)
  assert.equal(saveResult.reason, 'unavailable')
  assert.equal(saveResult.message, STORAGE_MESSAGES.unavailable)

  const throwingStorage = {
    getItem() {
      throw new Error('SecurityError')
    },
    setItem() {
      throw new Error('SecurityError')
    },
  }
  assert.equal(loadStore(throwingStorage).status, 'unavailable')
  assert.equal(saveStore(store, throwingStorage).ok, false)
  assert.equal(saveStore(store, throwingStorage).reason, 'unknown')
})

test('saveStore reports full storage without throwing or corrupting existing data', () => {
  const storage = createFakeStorage()
  const store = makeStore()
  assert.equal(saveStore(store, storage).ok, true)
  const before = storage.items.get(STORAGE_KEY)

  storage.setItem = () => {
    const error = new Error('Quota exceeded')
    error.name = 'QuotaExceededError'
    throw error
  }

  const result = saveStore(store, storage)
  assert.deepEqual(result, {
    ok: false,
    reason: 'quota',
    message: STORAGE_MESSAGES.full,
  })
  assert.equal(storage.items.get(STORAGE_KEY), before)
})

test('saveStore treats the legacy quota code as full and rejects invalid data', () => {
  const store = makeStore()
  const legacyQuotaStorage = {
    getItem: () => null,
    setItem() {
      const error = new Error('Quota exceeded')
      error.code = 22
      throw error
    },
  }
  assert.equal(saveStore(store, legacyQuotaStorage).reason, 'quota')

  let writes = 0
  const untouchedStorage = {
    getItem: () => null,
    setItem() {
      writes += 1
    },
  }

  for (const invalidStore of [
    null,
    { projects: [] },
    { version: 99, projects: [] },
    { version: DATA_VERSION, projects: 'not an array' },
  ]) {
    const result = saveStore(invalidStore, untouchedStorage)
    assert.equal(result.ok, false)
    assert.equal(result.reason, 'invalid')
    assert.equal(result.message, STORAGE_MESSAGES.invalid)
  }
  assert.equal(writes, 0)
})

test('saveStore normalizes data before writing', () => {
  const storage = createFakeStorage()
  const store = makeStore()

  const result = saveStore(store, storage)
  assert.equal(result.ok, true)
  assert.deepEqual(JSON.parse(storage.items.get(STORAGE_KEY)), store)
})

test('saveStore accepts valid data regardless of object key order', () => {
  const storage = createFakeStorage()
  const store = makeStore()
  const reordered = {
    projects: store.projects.map((project) => ({
      ads: project.ads.map((ad) => ({
        creativeDirection: ad.creativeDirection,
        language: ad.language,
        content: ad.content,
        idea: ad.idea,
        occasion: ad.occasion,
        updatedAt: ad.updatedAt,
        createdAt: ad.createdAt,
        id: ad.id,
      })),
      profile: {
        socialInsights: project.profile.socialInsights,
        socialLinks: project.profile.socialLinks,
        productInsights: project.profile.productInsights,
        productLink: project.profile.productLink,
        language: project.profile.language,
        tone: project.profile.tone,
        prices: project.profile.prices,
        products: project.profile.products,
        businessName: project.profile.businessName,
      },
      updatedAt: project.updatedAt,
      createdAt: project.createdAt,
      id: project.id,
    })),
    version: store.version,
  }

  assert.deepEqual(saveStore(reordered, storage), { ok: true })
  assert.deepEqual(loadStore(storage).store, store)
})
test('supportsVoiceover is true for the eleven Bulbul languages and false for Maithili', () => {
  assert.equal(supportsVoiceover('en'), true)
  assert.equal(supportsVoiceover('hi'), true)
  assert.equal(supportsVoiceover('mai'), false)
  const maithili = getLanguageLabel('mai')
  assert.ok(maithili && maithili !== 'mai')
})

test('normalizeCreativeDirection cleans scenes and falls back safely', () => {
  const direction = normalizeCreativeDirection({
    headline: '  Light up the year  ',
    subheadline: '  Handmade soy candles  ',
    cta: '  Gift a glow  ',
    palette: 'rose',
    posterLayout: 'split',
    videoScenes: [
      { kicker: ' 01 ', text: ' First scene ' },
      { kicker: ' 02 ', text: ' Second scene ' },
      { kicker: ' 03 ', text: ' Third scene ' },
    ],
  })
  assert.deepEqual(direction, {
    headline: 'Light up the year',
    subheadline: 'Handmade soy candles',
    cta: 'Gift a glow',
    palette: 'rose',
    posterLayout: 'split',
    videoScenes: [
      { kicker: '01', text: 'First scene' },
      { kicker: '02', text: 'Second scene' },
      { kicker: '03', text: 'Third scene' },
    ],
  })
  assert.equal(normalizeCreativeDirection({ headline: 'Only headline' }), null)
  assert.equal(normalizeCreativeDirection(null), null)

  const saved = createSavedAd(
    {
      occasion: 'New Year',
      idea: { title: 'Glow', reason: 'Fits gifting.' },
      content: VALID_AD.content,
      language: 'en',
      creativeDirection: direction,
    },
    { id: 'ad_creative', now: '2026-01-01T00:00:00.000Z' },
  )
  assert.deepEqual(saved.creativeDirection, direction)
})
