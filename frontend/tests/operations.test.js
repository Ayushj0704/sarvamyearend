import test from 'node:test'
import assert from 'node:assert/strict'

import {
  DATA_VERSION,
  createEmptyStore,
  createSavedAd,
} from '../src/features/projects/model.js'
import {
  addProject,
  addSavedAd,
  deleteSavedAd,
  duplicateSavedAd,
  findProject,
  findSavedAd,
  listProjects,
  listSavedAds,
  updateProjectProfile,
  updateSavedAdContent,
} from '../src/features/projects/operations.js'
import {
  loadStore,
  saveStore,
} from '../src/features/projects/storage.js'

const PROFILE = {
  businessName: 'Meera Candles',
  products: 'Handmade soy candles\nGift sets',
  prices: '',
  tone: 'friendly',
  language: 'en',
}

function makeFakeStorage() {
  const items = new Map()
  return {
    items,
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
  }
}

test('addProject appends a project without mutating the existing store', () => {
  const store = createEmptyStore()
  const result = addProject(store, PROFILE, {
    id: 'prj_first',
    now: '2026-03-01T10:00:00.000Z',
  })

  assert.deepEqual(store, createEmptyStore())
  assert.notEqual(result.store, store)
  assert.equal(result.store.version, DATA_VERSION)
  assert.equal(result.store.projects.length, 1)
  assert.equal(result.project.id, 'prj_first')
  assert.equal(result.store.projects[0], result.project)
  assert.equal(result.project.profile.businessName, 'Meera Candles')
  assert.equal(result.project.createdAt, '2026-03-01T10:00:00.000Z')
  assert.equal(result.project.updatedAt, '2026-03-01T10:00:00.000Z')
  assert.deepEqual(result.project.ads, [])
})

test('addProject rejects an invalid profile', () => {
  assert.throws(
    () => addProject(createEmptyStore(), { businessName: 'No products' }),
    (error) =>
      error.name === 'ProfileValidationError' &&
      Boolean(error.errors.products),
  )
})

test('updateProjectProfile updates one project and keeps its ads', () => {
  const first = addProject(createEmptyStore(), PROFILE, {
    id: 'prj_first',
    now: '2026-03-01T10:00:00.000Z',
  })
  const second = addProject(first.store, {
    ...PROFILE,
    businessName: 'Second Shop',
  }, {
    id: 'prj_second',
    now: '2026-03-02T10:00:00.000Z',
  })
  const ad = createSavedAd(
    {
      occasion: 'Holi',
      idea: { title: 'Colourful gifting', reason: 'Holi is coming.' },
      content: { instagramCaption: 'Happy Holi' },
      language: 'en',
    },
    { id: 'ad_first', now: '2026-03-03T10:00:00.000Z' },
  )
  const before = {
    ...second.store,
    projects: second.store.projects.map((project) =>
      project.id === 'prj_first' ? { ...project, ads: [ad] } : project,
    ),
  }

  const result = updateProjectProfile(
    before,
    'prj_first',
    {
      ...PROFILE,
      businessName: 'Meera Candle Studio',
      prices: 'Gift set ₹499',
      tone: 'festive',
      language: 'hi',
    },
    { now: '2026-03-04T10:00:00.000Z' },
  )

  assert.equal(before.projects[0].profile.businessName, 'Meera Candles')
  assert.equal(result.project.id, 'prj_first')
  assert.equal(result.project.createdAt, '2026-03-01T10:00:00.000Z')
  assert.equal(result.project.updatedAt, '2026-03-04T10:00:00.000Z')
  assert.equal(result.project.profile.businessName, 'Meera Candle Studio')
  assert.equal(result.project.profile.prices, 'Gift set ₹499')
  assert.equal(result.project.profile.tone, 'festive')
  assert.equal(result.project.profile.language, 'hi')
  assert.deepEqual(result.project.ads, [ad])
  assert.equal(result.store.projects[0].id, 'prj_first')
  assert.equal(result.store.projects[1].id, 'prj_second')
  assert.equal(result.store.projects[1].profile.businessName, 'Second Shop')
})

test('updateProjectProfile reports missing projects and invalid profiles', () => {
  const { store } = addProject(createEmptyStore(), PROFILE, {
    id: 'prj_first',
    now: '2026-03-01T10:00:00.000Z',
  })

  assert.throws(
    () => updateProjectProfile(store, 'missing', PROFILE),
    (error) => error.name === 'ProjectNotFoundError',
  )
  assert.throws(
    () =>
      updateProjectProfile(store, 'prj_first', {
        ...PROFILE,
        businessName: '',
      }),
    (error) =>
      error.name === 'ProfileValidationError' &&
      Boolean(error.errors.businessName),
  )
})

test('listProjects returns newest-updated first without changing the store', () => {
  const first = addProject(createEmptyStore(), PROFILE, {
    id: 'prj_old',
    now: '2026-03-01T10:00:00.000Z',
  })
  const second = addProject(first.store, PROFILE, {
    id: 'prj_new',
    now: '2026-03-02T10:00:00.000Z',
  })
  const third = addProject(second.store, PROFILE, {
    id: 'prj_middle',
    now: '2026-03-03T10:00:00.000Z',
  })
  const updated = updateProjectProfile(
    third.store,
    'prj_old',
    PROFILE,
    { now: '2026-03-04T10:00:00.000Z' },
  )

  const orderBefore = updated.store.projects.map((project) => project.id)
  const listed = listProjects(updated.store)
  assert.deepEqual(
    listed.map((project) => project.id),
    ['prj_old', 'prj_middle', 'prj_new'],
  )
  assert.deepEqual(
    updated.store.projects.map((project) => project.id),
    orderBefore,
  )
  assert.equal(findProject(updated.store, 'prj_middle')?.id, 'prj_middle')
  assert.equal(findProject(updated.store, 'missing'), null)
})

test('project operations produce stores that persist and reload cleanly', () => {
  const storage = makeFakeStorage()
  const added = addProject(createEmptyStore(), PROFILE, {
    id: 'prj_first',
    now: '2026-03-01T10:00:00.000Z',
  })
  const updated = updateProjectProfile(
    added.store,
    'prj_first',
    { ...PROFILE, tone: 'simple' },
    { now: '2026-03-02T10:00:00.000Z' },
  )

  assert.deepEqual(saveStore(updated.store, storage), { ok: true })
  const loaded = loadStore(storage)
  assert.equal(loaded.status, 'ok')
  assert.deepEqual(loaded.store, updated.store)
  assert.equal(loaded.store.projects[0].profile.tone, 'simple')
})

const AD_INPUT = {
  occasion: 'Holi sale',
  idea: {
    title: 'Colourful gifting',
    reason: 'Holi is a natural gifting moment.',
  },
  content: {
    instagramCaption: 'Add colour to Holi with our gift set.',
    whatsappMessage: 'Planning a Holi gift? Our sets are ready.',
    videoScript: '1. Show the gift set.\n2. Open it on the table.',
    voiceoverScript: 'Make Holi colourful with our gift set.',
  },
  language: 'en',
}

function makeProjectStoreWithTwoProjects() {
  const first = addProject(createEmptyStore(), PROFILE, {
    id: 'prj_first',
    now: '2026-03-01T10:00:00.000Z',
  })
  return addProject(
    first.store,
    { ...PROFILE, businessName: 'Second Shop' },
    { id: 'prj_second', now: '2026-03-02T10:00:00.000Z' },
  ).store
}

test('addSavedAd saves an ad to one project without touching other projects', () => {
  const store = makeProjectStoreWithTwoProjects()
  const beforeSecondUpdatedAt = store.projects[1].updatedAt

  const result = addSavedAd(store, 'prj_first', AD_INPUT, {
    id: 'ad_holi',
    now: '2026-03-05T10:00:00.000Z',
  })

  assert.deepEqual(store.projects[0].ads, [])
  assert.notEqual(result.store, store)
  assert.equal(result.ad.id, 'ad_holi')
  assert.equal(result.ad.occasion, 'Holi sale')
  assert.equal(result.ad.createdAt, '2026-03-05T10:00:00.000Z')
  assert.equal(result.ad.updatedAt, '2026-03-05T10:00:00.000Z')
  assert.equal(result.project.id, 'prj_first')
  assert.equal(result.project.updatedAt, '2026-03-05T10:00:00.000Z')
  assert.deepEqual(result.project.ads, [result.ad])
  assert.equal(result.store.projects[0], result.project)
  assert.deepEqual(result.store.projects[1].ads, [])
  assert.equal(result.store.projects[1].updatedAt, beforeSecondUpdatedAt)
})

test('saved ad operations persist and reload cleanly', () => {
  const storage = makeFakeStorage()
  const added = addProject(createEmptyStore(), PROFILE, {
    id: 'prj_first',
    now: '2026-03-01T10:00:00.000Z',
  })
  const saved = addSavedAd(added.store, 'prj_first', AD_INPUT, {
    id: 'ad_holi',
    now: '2026-03-05T10:00:00.000Z',
  })

  assert.deepEqual(saveStore(saved.store, storage), { ok: true })
  const loaded = loadStore(storage)
  assert.equal(loaded.status, 'ok')
  assert.deepEqual(loaded.store, saved.store)
  assert.equal(loaded.store.projects[0].ads[0].content.instagramCaption, AD_INPUT.content.instagramCaption)
})

test('duplicateSavedAd creates a new ad copy and keeps the original', () => {
  const store = makeProjectStoreWithTwoProjects()
  const saved = addSavedAd(store, 'prj_first', AD_INPUT, {
    id: 'ad_original',
    now: '2026-03-05T10:00:00.000Z',
  })
  const before = saved.store

  const duplicated = duplicateSavedAd(before, 'prj_first', 'ad_original', {
    id: 'ad_copy',
    now: '2026-03-06T11:00:00.000Z',
  })

  assert.equal(before.projects[0].ads.length, 1)
  assert.equal(duplicated.ad.id, 'ad_copy')
  assert.notEqual(duplicated.ad.id, 'ad_original')
  assert.equal(duplicated.ad.createdAt, '2026-03-06T11:00:00.000Z')
  assert.equal(duplicated.ad.updatedAt, '2026-03-06T11:00:00.000Z')
  assert.equal(duplicated.ad.occasion, AD_INPUT.occasion)
  assert.deepEqual(duplicated.ad.idea, AD_INPUT.idea)
  assert.deepEqual(duplicated.ad.content, AD_INPUT.content)
  assert.equal(duplicated.ad.language, AD_INPUT.language)
  assert.deepEqual(
    duplicated.project.ads.map((ad) => ad.id),
    ['ad_original', 'ad_copy'],
  )
  assert.equal(duplicated.project.updatedAt, '2026-03-06T11:00:00.000Z')
  assert.deepEqual(duplicated.store.projects[0].ads[0], before.projects[0].ads[0])

  assert.throws(
    () => duplicateSavedAd(before, 'missing', 'ad_original'),
    (error) => error.name === 'ProjectNotFoundError',
  )
  assert.throws(
    () => duplicateSavedAd(before, 'prj_first', 'missing'),
    (error) => error.name === 'AdNotFoundError',
  )
})

test('updateSavedAdContent edits one ad and preserves its identity and other data', () => {
  const store = makeProjectStoreWithTwoProjects()
  const saved = addSavedAd(store, 'prj_first', AD_INPUT, {
    id: 'ad_holi',
    now: '2026-03-05T10:00:00.000Z',
  })
  const otherAd = addSavedAd(saved.store, 'prj_first', {
    ...AD_INPUT,
    occasion: 'Diwali',
  }, {
    id: 'ad_diwali',
    now: '2026-03-05T11:00:00.000Z',
  })
  const before = otherAd.store
  const previousUpdatedAt = before.projects[1].updatedAt

  const result = updateSavedAdContent(
    before,
    'prj_first',
    'ad_holi',
    {
      instagramCaption: '  A shorter Holi caption.  ',
      whatsappMessage: 'New WhatsApp message.',
      videoScript: '1. New scene.',
      voiceoverScript: 'New voiceover.',
    },
    { now: '2026-03-07T09:00:00.000Z' },
  )

  assert.equal(before.projects[0].ads[0].content.instagramCaption, AD_INPUT.content.instagramCaption)
  assert.equal(result.ad.id, 'ad_holi')
  assert.equal(result.ad.createdAt, '2026-03-05T10:00:00.000Z')
  assert.equal(result.ad.updatedAt, '2026-03-07T09:00:00.000Z')
  assert.equal(result.ad.occasion, AD_INPUT.occasion)
  assert.deepEqual(result.ad.idea, AD_INPUT.idea)
  assert.equal(result.ad.language, AD_INPUT.language)
  assert.deepEqual(result.ad.content, {
    instagramCaption: 'A shorter Holi caption.',
    whatsappMessage: 'New WhatsApp message.',
    videoScript: '1. New scene.',
    voiceoverScript: 'New voiceover.',
  })
  assert.equal(result.project.updatedAt, '2026-03-07T09:00:00.000Z')
  assert.deepEqual(
    result.project.ads.map((ad) => ad.id),
    ['ad_holi', 'ad_diwali'],
  )
  assert.equal(result.project.ads[1].content.instagramCaption, AD_INPUT.content.instagramCaption)
  assert.equal(result.store.projects[0], result.project)
  assert.equal(result.store.projects[1].updatedAt, previousUpdatedAt)

  assert.throws(
    () => updateSavedAdContent(before, 'missing', 'ad_holi', AD_INPUT.content),
    (error) => error.name === 'ProjectNotFoundError',
  )
  assert.throws(
    () => updateSavedAdContent(before, 'prj_first', 'missing', AD_INPUT.content),
    (error) => error.name === 'AdNotFoundError',
  )
  assert.throws(
    () =>
      updateSavedAdContent(before, 'prj_first', 'ad_holi', {
        instagramCaption: '   ',
        whatsappMessage: '',
        videoScript: '',
        voiceoverScript: '',
      }),
    /at least one piece of content/,
  )
  assert.equal(before.projects[0].ads[0].content.instagramCaption, AD_INPUT.content.instagramCaption)
})

test('deleteSavedAd removes only the chosen ad and reports missing records', () => {
  const store = makeProjectStoreWithTwoProjects()
  const first = addSavedAd(store, 'prj_first', AD_INPUT, {
    id: 'ad_first',
    now: '2026-03-05T10:00:00.000Z',
  })
  const second = addSavedAd(first.store, 'prj_first', {
    ...AD_INPUT,
    occasion: 'Diwali',
  }, {
    id: 'ad_second',
    now: '2026-03-06T10:00:00.000Z',
  })
  const before = second.store

  const result = deleteSavedAd(before, 'prj_first', 'ad_first', {
    now: '2026-03-07T10:00:00.000Z',
  })

  assert.equal(before.projects[0].ads.length, 2)
  assert.equal(result.ad.id, 'ad_first')
  assert.deepEqual(
    result.project.ads.map((ad) => ad.id),
    ['ad_second'],
  )
  assert.equal(result.project.updatedAt, '2026-03-07T10:00:00.000Z')
  assert.equal(result.store.projects[0], result.project)
  assert.equal(result.store.projects[1], before.projects[1])

  assert.throws(
    () => deleteSavedAd(before, 'missing', 'ad_first'),
    (error) => error.name === 'ProjectNotFoundError',
  )
  assert.throws(
    () => deleteSavedAd(before, 'prj_first', 'missing'),
    (error) => error.name === 'AdNotFoundError',
  )
})

test('listSavedAds returns newest-updated first and findSavedAd finds one ad', () => {
  const store = makeProjectStoreWithTwoProjects()
  const first = addSavedAd(store, 'prj_first', AD_INPUT, {
    id: 'ad_older',
    now: '2026-03-05T10:00:00.000Z',
  })
  const second = addSavedAd(first.store, 'prj_first', {
    ...AD_INPUT,
    occasion: 'New Year',
  }, {
    id: 'ad_newer',
    now: '2026-03-06T10:00:00.000Z',
  })
  const project = second.project

  assert.deepEqual(
    listSavedAds(project).map((ad) => ad.id),
    ['ad_newer', 'ad_older'],
  )
  assert.deepEqual(
    project.ads.map((ad) => ad.id),
    ['ad_older', 'ad_newer'],
  )
  assert.equal(findSavedAd(project, 'ad_older')?.occasion, AD_INPUT.occasion)
  assert.equal(findSavedAd(project, 'missing'), null)
  assert.equal(findSavedAd(project, ''), null)
})

test('addSavedAd rejects missing projects and invalid ads without mutating the store', () => {
  const store = makeProjectStoreWithTwoProjects()
  assert.throws(
    () => addSavedAd(store, 'missing', AD_INPUT),
    (error) => error.name === 'ProjectNotFoundError',
  )
  assert.throws(() => addSavedAd(store, 'prj_first', { content: {} }))
  assert.deepEqual(store.projects[0].ads, [])
})
