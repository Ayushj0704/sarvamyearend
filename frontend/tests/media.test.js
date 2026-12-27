import test from 'node:test'
import assert from 'node:assert/strict'

import {
  IMAGE_AD_TEMPLATES,
  MAX_PHOTO_FILE_BYTES,
  getCanvasFontFamily,
  imageAdFilename,
  validatePhotoFile,
  videoAdFilename,
  wrapTextLines,
} from '../src/features/ads/media.js'

const measure = (text) => text.length * 10

test('there are three browser image ad templates with unique ids', () => {
  assert.equal(IMAGE_AD_TEMPLATES.length, 3)
  assert.equal(new Set(IMAGE_AD_TEMPLATES.map((item) => item.id)).size, 3)
})

test('validatePhotoFile rejects missing, empty, oversized and wrong-type photos', () => {
  assert.match(validatePhotoFile(null), /Choose a product photo/)
  assert.match(validatePhotoFile({ size: 0, type: 'image/png' }), /empty/)
  assert.match(
    validatePhotoFile({ size: MAX_PHOTO_FILE_BYTES + 1, type: 'image/png' }),
    /too large/,
  )
  assert.match(
    validatePhotoFile({ size: 100, type: 'image/gif' }),
    /JPG, PNG or WebP/,
  )
  assert.equal(validatePhotoFile({ size: 100, type: 'image/png' }), '')
  assert.equal(validatePhotoFile({ size: 100, type: 'image/webp' }), '')
  assert.equal(validatePhotoFile({ size: 100, type: '' }), '')
})

test('wrapTextLines wraps words and breaks long words within maxLines', () => {
  assert.deepEqual(
    wrapTextLines('Light up the new year with candles', 120, measure, 2),
    ['Light up the', 'new year…'],
  )
  assert.deepEqual(wrapTextLines('', 100, measure, 3), [])
  assert.deepEqual(wrapTextLines('short', 100, measure, 2), ['short'])
  const longWord = wrapTextLines('abcdefghijklmnop', 50, measure, 2)
  assert.equal(longWord.length, 2)
  assert.equal(longWord[0], 'abcde')
  assert.ok(longWord[1].endsWith('…'))
})

test('wrapTextLines keeps all lines when they fit', () => {
  assert.deepEqual(
    wrapTextLines('One two three', 80, measure, 3),
    ['One two', 'three'],
  )
})

test('getCanvasFontFamily uses Noto script fonts for Indian languages', () => {
  assert.match(getCanvasFontFamily('hi'), /Noto Sans Devanagari/)
  assert.match(getCanvasFontFamily('ta'), /Noto Sans Tamil/)
  assert.match(getCanvasFontFamily('bn'), /Noto Sans Bengali/)
  assert.match(getCanvasFontFamily('en'), /Noto Sans/)
  assert.match(getCanvasFontFamily('unknown'), /Noto Sans/)
})

test('ad filenames are safe and readable', () => {
  const ad = { occasion: 'Diwali Gift Sets!' }
  assert.equal(imageAdFilename(ad, 'poster'), 'autoad-image-diwali-gift-sets-poster.png')
  assert.equal(videoAdFilename(ad), 'autoad-video-diwali-gift-sets.mp4')
  assert.equal(imageAdFilename({ occasion: 'दिवाली' }, 'frame'), 'autoad-image-ad-frame.png')
})
