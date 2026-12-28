import test from 'node:test'
import assert from 'node:assert/strict'

import {
  MEDIA_KINDS,
  deleteAdMedia,
  deleteStoredMedia,
  getStoredMedia,
  mediaKey,
  putStoredMedia,
} from '../src/features/ads/mediaStore.js'

test('mediaKey is stable and distinct per project, ad and kind', () => {
  assert.equal(mediaKey('prj-1', 'ad-1', 'photo'), 'prj-1::ad-1::photo')
  assert.notEqual(
    mediaKey('prj-1', 'ad-1', MEDIA_KINDS.photo),
    mediaKey('prj-1', 'ad-2', MEDIA_KINDS.photo),
  )
  assert.notEqual(
    mediaKey('prj-1', 'ad-1', MEDIA_KINDS.video),
    mediaKey('prj-1', 'ad-1', MEDIA_KINDS.voiceover),
  )
})

test('media store fails safely when IndexedDB is unavailable', async () => {
  const options = { indexedDBImpl: null }
  assert.equal(await getStoredMedia('prj-1', 'ad-1', 'photo', options), null)
  assert.equal(
    await putStoredMedia('prj-1', 'ad-1', 'photo', new Blob(['x']), {}, options),
    false,
  )
  assert.equal(
    await deleteStoredMedia('prj-1', 'ad-1', 'photo', options),
    false,
  )
  assert.equal(await deleteAdMedia('prj-1', 'ad-1', options), false)
})

test('media store rejects missing ids and empty blobs', async () => {
  assert.equal(await getStoredMedia('', 'ad-1', 'photo'), null)
  assert.equal(await putStoredMedia('prj-1', 'ad-1', 'photo', null), false)
  assert.equal(await putStoredMedia('prj-1', 'ad-1', 'photo', {}), false)
})
