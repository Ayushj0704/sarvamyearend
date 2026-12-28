import test from 'node:test'
import assert from 'node:assert/strict'

import {
  canShareFile,
  copyTextToClipboard,
  downloadBlob,
  shareOrDownload,
} from '../src/lib/share.js'

function makeFakeDocument() {
  const link = {
    style: {},
    clicked: 0,
    removed: 0,
    click() {
      this.clicked += 1
    },
    remove() {
      this.removed += 1
    },
  }
  const appended = []
  return {
    link,
    appended,
    createElement(tag) {
      assert.equal(tag, 'a')
      return link
    },
    body: {
      appendChild(node) {
        appended.push(node)
      },
    },
  }
}

test('downloadBlob creates a temporary link and revokes its URL', () => {
  const documentImpl = makeFakeDocument()
  const revoked = []
  const urlImpl = {
    createObjectURL: () => 'blob:autoad-download',
    revokeObjectURL: (url) => revoked.push(url),
  }
  const timers = []

  const ok = downloadBlob(new Blob(['png']), 'ad.png', {
    documentImpl,
    urlImpl,
    setTimeoutImpl: (fn) => {
      timers.push(fn)
      return 1
    },
  })

  assert.equal(ok, true)
  assert.equal(documentImpl.link.href, 'blob:autoad-download')
  assert.equal(documentImpl.link.download, 'ad.png')
  assert.equal(documentImpl.link.clicked, 1)
  assert.equal(documentImpl.link.removed, 1)
  assert.equal(documentImpl.appended.length, 1)
  assert.deepEqual(revoked, [])
  timers.forEach((fn) => fn())
  assert.deepEqual(revoked, ['blob:autoad-download'])
})

test('downloadBlob returns false when browser download is unavailable', () => {
  assert.equal(downloadBlob(new Blob(['x']), 'x.png', { documentImpl: null }), false)
  assert.equal(
    downloadBlob(new Blob(['x']), 'x.png', {
      documentImpl: { createElement: () => ({ style: {} }) },
      urlImpl: {},
    }),
    false,
  )
})

test('canShareFile checks navigator.share and navigator.canShare safely', () => {
  const file = { name: 'ad.png' }
  assert.equal(canShareFile(file, null), false)
  assert.equal(canShareFile(file, { share: () => {} }), false)
  assert.equal(
    canShareFile(file, {
      share: () => {},
      canShare: () => true,
    }),
    true,
  )
  assert.equal(
    canShareFile(file, {
      share: () => {},
      canShare: () => {
        throw new Error('nope')
      },
    }),
    false,
  )
})

test('shareOrDownload shares a File when the Web Share API supports it', async () => {
  const shared = []
  const navigatorImpl = {
    canShare: (payload) => payload.files.length === 1,
    share: async (payload) => {
      shared.push(payload)
    },
  }
  let fallbackCalls = 0
  const result = await shareOrDownload(
    new Blob(['png'], { type: 'image/png' }),
    { filename: 'image.png', title: 'Image ad', text: 'Diwali' },
    {
      navigatorImpl,
      FileImpl: globalThis.File,
      downloadImpl: () => {
        fallbackCalls += 1
        return true
      },
    },
  )

  assert.deepEqual(result, { status: 'shared' })
  assert.equal(fallbackCalls, 0)
  assert.equal(shared.length, 1)
  assert.equal(shared[0].files.length, 1)
  assert.equal(shared[0].files[0].name, 'image.png')
  assert.equal(shared[0].files[0].type, 'image/png')
  assert.equal(shared[0].title, 'Image ad')
  assert.equal(shared[0].text, 'Diwali')
})

test('shareOrDownload falls back to download when sharing is unsupported', async () => {
  const downloads = []
  const result = await shareOrDownload(
    new Blob(['mp4'], { type: 'video/mp4' }),
    { filename: 'video.mp4' },
    {
      navigatorImpl: {},
      FileImpl: globalThis.File,
      downloadImpl: (blob, filename) => {
        downloads.push([blob.type, filename])
        return true
      },
    },
  )

  assert.equal(result.status, 'downloaded')
  assert.match(result.message, /downloaded instead/)
  assert.deepEqual(downloads, [['video/mp4', 'video.mp4']])
})

test('shareOrDownload treats a cancelled share as cancelled and does not download', async () => {
  const navigatorImpl = {
    canShare: () => true,
    share: async () => {
      const error = new Error('cancelled')
      error.name = 'AbortError'
      throw error
    },
  }
  let downloads = 0
  const result = await shareOrDownload(
    new Blob(['png'], { type: 'image/png' }),
    { filename: 'image.png' },
    {
      navigatorImpl,
      FileImpl: globalThis.File,
      downloadImpl: () => {
        downloads += 1
        return true
      },
    },
  )

  assert.deepEqual(result, { status: 'cancelled' })
  assert.equal(downloads, 0)
})

test('shareOrDownload falls back to download after a non-cancel share error', async () => {
  const navigatorImpl = {
    canShare: () => true,
    share: async () => {
      const error = new Error('not allowed')
      error.name = 'NotAllowedError'
      throw error
    },
  }
  const downloads = []
  const result = await shareOrDownload(
    new Blob(['wav'], { type: 'audio/wav' }),
    { filename: 'voiceover.wav' },
    {
      navigatorImpl,
      FileImpl: globalThis.File,
      downloadImpl: (blob, filename) => {
        downloads.push(filename)
        return true
      },
    },
  )

  assert.equal(result.status, 'downloaded')
  assert.deepEqual(downloads, ['voiceover.wav'])
})

test('shareOrDownload reports an error when no share or download is available', async () => {
  const result = await shareOrDownload(
    new Blob(['x']),
    { filename: 'x.png' },
    {
      navigatorImpl: {},
      FileImpl: globalThis.File,
      downloadImpl: () => false,
    },
  )
  assert.equal(result.status, 'error')
  assert.match(result.message, /not supported/)
})

test('copyTextToClipboard uses the async clipboard API when available', async () => {
  const copied = []
  const ok = await copyTextToClipboard('My caption', {
    navigatorImpl: {
      clipboard: {
        writeText: async (value) => {
          copied.push(value)
        },
      },
    },
    documentImpl: null,
  })
  assert.equal(ok, true)
  assert.deepEqual(copied, ['My caption'])
})

test('copyTextToClipboard falls back to execCommand and handles missing APIs', async () => {
  let selected = 0
  let removed = 0
  const area = {
    value: '',
    style: {},
    setAttribute() {},
    select() {
      selected += 1
    },
    remove() {
      removed += 1
    },
  }
  const documentImpl = {
    createElement: () => area,
    body: { appendChild() {} },
    execCommand: (command) => command === 'copy',
  }
  assert.equal(
    await copyTextToClipboard('Caption\ntext', {
      navigatorImpl: {},
      documentImpl,
    }),
    true,
  )
  assert.equal(area.value, 'Caption\ntext')
  assert.equal(selected, 1)
  assert.equal(removed, 1)
  assert.equal(
    await copyTextToClipboard('', { navigatorImpl: {}, documentImpl }),
    false,
  )
  assert.equal(
    await copyTextToClipboard('Caption', {
      navigatorImpl: {},
      documentImpl: null,
    }),
    false,
  )
})
