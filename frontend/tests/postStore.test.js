import test from 'node:test'
import assert from 'node:assert/strict'

import {
  FINAL_POSTS_STORAGE_KEY,
  SOCIALS_STORAGE_KEY,
  buildCanvaLink,
  buildCompletePostText,
  buildWhatsAppShareUrl,
  buildXShareUrl,
  getFinalPost,
  getSocialHandles,
  removeFinalPost,
  sanitizeHandlesInput,
  saveFinalPost,
  saveSocialHandles,
} from '../src/features/ads/postStore.js'

function makeStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem(key) {
      return data.has(key) ? data.get(key) : null
    },
    setItem(key, value) {
      data.set(key, String(value))
    },
    removeItem(key) {
      data.delete(key)
    },
  }
}

test('sanitizeHandlesInput limits lengths and ignores bad shapes', () => {
  assert.deepEqual(sanitizeHandlesInput(null), {
    instagram: '',
    whatsapp: '',
    x: '',
    facebook: '',
  })
  const long = 'a'.repeat(600)
  const clean = sanitizeHandlesInput({
    instagram: long,
    whatsapp: 123,
    x: '@mybrand',
  })
  assert.equal(clean.instagram.length, 500)
  assert.equal(clean.whatsapp, '')
  assert.equal(clean.x, '@mybrand')
  assert.equal(clean.facebook, '')
})

test('buildCompletePostText appends handles under the caption', () => {
  assert.equal(
    buildCompletePostText({
      caption: '  New candles just arrived.  ',
      handles: {
        instagram: 'mybrand',
        whatsapp: '+91 98765 43210',
        x: '@candleco',
        facebook: 'Candle Co',
      },
    }),
    'New candles just arrived.\n\nInstagram: @mybrand\nWhatsApp: +91 98765 43210\nX: @candleco\nFacebook: @Candle Co',
  )
  assert.equal(
    buildCompletePostText({
      caption: '',
      handles: { instagram: '@mybrand' },
    }),
    'Instagram: @mybrand',
  )
  assert.equal(
    buildCompletePostText({ caption: 'Just a caption', handles: {} }),
    'Just a caption',
  )
  assert.equal(buildCompletePostText({}), '')
})

test('share links encode caption text and handles', () => {
  assert.equal(
    buildWhatsAppShareUrl('+91 98765 43210', 'Hi there'),
    'https://wa.me/919876543210?text=Hi%20there',
  )
  assert.equal(
    buildWhatsAppShareUrl('', 'Hi there'),
    'https://wa.me/?text=Hi%20there',
  )
  const xUrl = buildXShareUrl('New post', '@my_brand')
  assert.match(xUrl, /^https:\/\/twitter\.com\/intent\/tweet\?/)
  assert.match(xUrl, /text=New\+post/)
  assert.match(xUrl, /via=my_brand/)
  assert.doesNotMatch(buildXShareUrl('New post', ''), /via=/)
})

test('Canva links switch between image and video creation pages', () => {
  assert.equal(buildCanvaLink('image'), 'https://www.canva.com/create/')
  assert.equal(
    buildCanvaLink('video'),
    'https://www.canva.com/create/videos/',
  )
  assert.equal(buildCanvaLink('unknown'), 'https://www.canva.com/create/')
})

test('social handles save and load per project safely', () => {
  const storage = makeStorage()
  assert.deepEqual(getSocialHandles('prj-1', storage), {
    instagram: '',
    whatsapp: '',
    x: '',
    facebook: '',
  })
  const saved = saveSocialHandles(
    'prj-1',
    { instagram: ' mybrand ', whatsapp: ' +91 98765 43210' },
    storage,
  )
  assert.equal(saved.ok, true)
  assert.deepEqual(getSocialHandles('prj-1', storage), {
    instagram: 'mybrand',
    whatsapp: '+91 98765 43210',
    x: '',
    facebook: '',
  })
  assert.equal(getSocialHandles('prj-2', storage).instagram, '')
  assert.match(storage.getItem(SOCIALS_STORAGE_KEY), /mybrand/)
})

test('final post metadata saves, updates and removes per ad', () => {
  const storage = makeStorage()
  assert.equal(getFinalPost('prj-1', 'ad-1', storage), null)
  const first = saveFinalPost(
    'prj-1',
    'ad-1',
    {
      format: 'image',
      templateId: 'poster',
      caption: 'Caption A',
      finalizedAt: '2026-01-01T00:00:00.000Z',
      adUpdatedAt: '2026-01-01T00:00:00.000Z',
    },
    storage,
  )
  assert.equal(first.ok, true)
  assert.deepEqual(getFinalPost('prj-1', 'ad-1', storage), {
    format: 'image',
    templateId: 'poster',
    caption: 'Caption A',
    finalizedAt: '2026-01-01T00:00:00.000Z',
    adUpdatedAt: '2026-01-01T00:00:00.000Z',
  })
  saveFinalPost(
    'prj-1',
    'ad-1',
    { format: 'video', caption: 'Caption B' },
    storage,
  )
  const updated = getFinalPost('prj-1', 'ad-1', storage)
  assert.equal(updated.format, 'video')
  assert.equal(updated.caption, 'Caption B')
  assert.equal(getFinalPost('prj-1', 'ad-2', storage), null)
  assert.match(storage.getItem(FINAL_POSTS_STORAGE_KEY), /Caption B/)
  assert.equal(removeFinalPost('prj-1', 'ad-1', storage).ok, true)
  assert.equal(getFinalPost('prj-1', 'ad-1', storage), null)
})

test('storage failures and corrupt data are handled gracefully', () => {
  const corrupt = makeStorage({ [SOCIALS_STORAGE_KEY]: '{not json' })
  assert.deepEqual(getSocialHandles('prj-1', corrupt), {
    instagram: '',
    whatsapp: '',
    x: '',
    facebook: '',
  })
  assert.equal(saveSocialHandles('prj-1', { x: 'brand' }, corrupt).ok, true)

  const unavailable = saveSocialHandles('prj-1', { x: 'brand' }, null)
  assert.equal(unavailable.ok, false)
  assert.equal(unavailable.reason, 'unavailable')
  assert.match(unavailable.message, /storage is unavailable/i)

  const full = {
    getItem: () => '{}',
    setItem: () => {
      const error = new Error('quota')
      error.name = 'QuotaExceededError'
      throw error
    },
  }
  const quotaResult = saveFinalPost(
    'prj-1',
    'ad-1',
    { format: 'image' },
    full,
  )
  assert.equal(quotaResult.ok, false)
  assert.equal(quotaResult.reason, 'quota')
  assert.match(quotaResult.message, /full/i)
})
