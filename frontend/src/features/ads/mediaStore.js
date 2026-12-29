/**
 * Browser IndexedDB persistence for large media files.
 * Text data stays in localStorage; photos, voiceovers and generated videos are
 * stored here per saved ad so they survive reloads and can be reopened later.
 * Every function resolves safely instead of throwing when storage is disabled.
 */

export const MEDIA_DB_NAME = 'autoad-media-v1'
export const MEDIA_STORE_NAME = 'media'

export const MEDIA_KINDS = Object.freeze({
  photo: 'photo',
  voiceover: 'voiceover',
  video: 'video',
  finalImage: 'final-image',
  aiPoster: 'ai-poster',
})

const dbPromises = new WeakMap()

export function mediaKey(projectId, adId, kind) {
  return `${projectId || ''}::${adId || ''}::${kind || ''}`
}

function resolveFactory(indexedDBImpl) {
  if (indexedDBImpl !== undefined) return indexedDBImpl
  try {
    return typeof globalThis !== 'undefined' ? globalThis.indexedDB : null
  } catch {
    return null
  }
}

function openDb(indexedDBImpl) {
  const factory = resolveFactory(indexedDBImpl)
  if (!factory || typeof factory.open !== 'function') {
    return Promise.resolve(null)
  }
  if (typeof WeakMap === 'function' && typeof factory === 'object') {
    const cached = dbPromises.get(factory)
    if (cached) return cached
    const pending = new Promise((resolve) => {
      let request
      try {
        request = factory.open(MEDIA_DB_NAME, 1)
      } catch {
        resolve(null)
        return
      }
      request.onupgradeneeded = () => {
        try {
          const db = request.result
          if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
            const store = db.createObjectStore(MEDIA_STORE_NAME, {
              keyPath: 'key',
            })
            store.createIndex('projectId', 'projectId', { unique: false })
          }
        } catch {
          // The request error handler will resolve null if the upgrade fails.
        }
      }
      request.onsuccess = () => resolve(request.result || null)
      request.onerror = () => resolve(null)
      request.onblocked = () => resolve(null)
    })
    dbPromises.set(factory, pending)
    return pending
  }
  return new Promise((resolve) => {
    try {
      const request = factory.open(MEDIA_DB_NAME, 1)
      request.onupgradeneeded = () => {
        try {
          const db = request.result
          if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
            const store = db.createObjectStore(MEDIA_STORE_NAME, {
              keyPath: 'key',
            })
            store.createIndex('projectId', 'projectId', { unique: false })
          }
        } catch {
          // Handled by request.onerror.
        }
      }
      request.onsuccess = () => resolve(request.result || null)
      request.onerror = () => resolve(null)
      request.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

function requestResult(request) {
  return new Promise((resolve) => {
    request.onsuccess = () => resolve(request.result ?? null)
    request.onerror = () => resolve(null)
  })
}

function isUsableRecord(record, kind) {
  return Boolean(
    record &&
      typeof record === 'object' &&
      record.kind === kind &&
      record.blob &&
      typeof record.blob === 'object' &&
      typeof record.blob.size === 'number',
  )
}

export async function getStoredMedia(
  projectId,
  adId,
  kind,
  { indexedDBImpl } = {},
) {
  if (!projectId || !adId || !kind) return null
  const db = await openDb(indexedDBImpl)
  if (!db) return null
  try {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readonly')
    const store = tx.objectStore(MEDIA_STORE_NAME)
    const record = await requestResult(store.get(mediaKey(projectId, adId, kind)))
    return isUsableRecord(record, kind) ? record : null
  } catch {
    return null
  }
}

export async function putStoredMedia(
  projectId,
  adId,
  kind,
  blob,
  meta = {},
  { indexedDBImpl } = {},
) {
  if (!projectId || !adId || !kind || !blob) return false
  if (typeof blob !== 'object' || typeof blob.size !== 'number') return false
  const db = await openDb(indexedDBImpl)
  if (!db) return false
  try {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite')
    const store = tx.objectStore(MEDIA_STORE_NAME)
    const record = {
      key: mediaKey(projectId, adId, kind),
      projectId,
      adId,
      kind,
      blob,
      name: typeof meta.name === 'string' ? meta.name : '',
      type: typeof meta.type === 'string' ? meta.type : blob.type || '',
      meta: meta && typeof meta === 'object' ? { ...meta } : {},
      updatedAt: new Date().toISOString(),
    }
    return await new Promise((resolve) => {
      let requestOk = false
      const request = store.put(record)
      request.onsuccess = () => {
        requestOk = true
      }
      request.onerror = () => resolve(false)
      tx.oncomplete = () => resolve(requestOk)
      tx.onerror = () => resolve(false)
      tx.onabort = () => resolve(false)
    })
  } catch {
    return false
  }
}

export async function deleteStoredMedia(
  projectId,
  adId,
  kind,
  { indexedDBImpl } = {},
) {
  if (!projectId || !adId || !kind) return false
  const db = await openDb(indexedDBImpl)
  if (!db) return false
  try {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite')
    const store = tx.objectStore(MEDIA_STORE_NAME)
    return await new Promise((resolve) => {
      let requestOk = false
      const request = store.delete(mediaKey(projectId, adId, kind))
      request.onsuccess = () => {
        requestOk = true
      }
      request.onerror = () => resolve(false)
      tx.oncomplete = () => resolve(requestOk)
      tx.onerror = () => resolve(false)
      tx.onabort = () => resolve(false)
    })
  } catch {
    return false
  }
}

export async function deleteAdMedia(
  projectId,
  adId,
  { indexedDBImpl } = {},
) {
  if (!projectId || !adId) return false
  const results = await Promise.all(
    Object.values(MEDIA_KINDS).map((kind) =>
      deleteStoredMedia(projectId, adId, kind, { indexedDBImpl }),
    ),
  )
  return results.some(Boolean)
}

export async function deleteProjectMedia(
  projectId,
  { indexedDBImpl } = {},
) {
  if (!projectId) return false
  const db = await openDb(indexedDBImpl)
  if (!db) return false
  try {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite')
    const store = tx.objectStore(MEDIA_STORE_NAME)
    return await new Promise((resolve) => {
      let removed = false
      const request = store.openCursor()
      request.onsuccess = () => {
        const cursor = request.result
        if (!cursor) {
          resolve(removed)
          return
        }
        if (cursor.value?.projectId === projectId) {
          removed = true
          cursor.delete()
        }
        cursor.continue()
      }
      request.onerror = () => resolve(false)
      tx.onerror = () => resolve(false)
      tx.onabort = () => resolve(false)
    })
  } catch {
    return false
  }
}
