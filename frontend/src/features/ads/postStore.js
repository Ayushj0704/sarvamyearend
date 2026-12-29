/**
 * localStorage persistence and text helpers for the complete post composer.
 * Handles and finalized post details are small text values, so they live in
 * localStorage next to the rest of the app's text data.
 */

export const SOCIALS_STORAGE_KEY = 'autoad.socials.v1'
export const FINAL_POSTS_STORAGE_KEY = 'autoad.final-posts.v1'

export const HANDLE_LIMIT = 500
export const CAPTION_LIMIT = 50000

export const CANVA_LINKS = Object.freeze({
  image: 'https://www.canva.com/create/',
  video: 'https://www.canva.com/create/videos/',
})

const POST_MESSAGES = Object.freeze({
  unavailable:
    "Browser storage is unavailable. Handles and finalized post details won't be saved after you close this page.",
  full: 'Browser storage is full. Delete an old ad or project to free space, then try again.',
  saveFailed:
    'Could not save final post details in this browser. They may be lost when you close this page.',
})

function resolveStorage(storage) {
  if (storage !== undefined) return storage
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

function isQuotaExceeded(error) {
  return (
    error?.name === 'QuotaExceededError' ||
    error?.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    error?.code === 22 ||
    error?.code === 1014
  )
}

function readMap(key, storage) {
  const target = resolveStorage(storage)
  if (!target) return {}
  try {
    const raw = target.getItem(key)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {}
    }
    return parsed
  } catch {
    return {}
  }
}

function writeMap(key, map, storage) {
  const target = resolveStorage(storage)
  if (!target) {
    return { ok: false, reason: 'unavailable', message: POST_MESSAGES.unavailable }
  }
  try {
    target.setItem(key, JSON.stringify(map))
    return { ok: true }
  } catch (error) {
    if (isQuotaExceeded(error)) {
      return { ok: false, reason: 'quota', message: POST_MESSAGES.full }
    }
    return { ok: false, reason: 'unknown', message: POST_MESSAGES.saveFailed }
  }
}

function cleanText(value, limit) {
  if (typeof value !== 'string') return ''
  return value.slice(0, limit)
}

export function sanitizeHandlesInput(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  return {
    instagram: cleanText(source.instagram, HANDLE_LIMIT),
    whatsapp: cleanText(source.whatsapp, HANDLE_LIMIT),
    x: cleanText(source.x, HANDLE_LIMIT),
    facebook: cleanText(source.facebook, HANDLE_LIMIT),
  }
}

export function sanitizeStoredHandles(raw) {
  const source = sanitizeHandlesInput(raw)
  return Object.fromEntries(
    Object.entries(source).map(([key, value]) => [key, value.trim()]),
  )
}

function withAtPrefix(value) {
  const clean = String(value || '').trim()
  if (!clean) return ''
  if (clean.startsWith('@') || /^https?:\/\//i.test(clean)) return clean
  return `@${clean}`
}

export function buildCompletePostText({ caption, handles } = {}) {
  const body = typeof caption === 'string' ? caption.trim() : ''
  const cleanHandles = sanitizeStoredHandles(handles)
  const lines = []
  if (cleanHandles.instagram) {
    lines.push(`Instagram: ${withAtPrefix(cleanHandles.instagram)}`)
  }
  if (cleanHandles.whatsapp) {
    lines.push(`WhatsApp: ${cleanHandles.whatsapp}`)
  }
  if (cleanHandles.x) {
    lines.push(`X: ${withAtPrefix(cleanHandles.x)}`)
  }
  if (cleanHandles.facebook) {
    lines.push(`Facebook: ${withAtPrefix(cleanHandles.facebook)}`)
  }
  if (!body) return lines.join('\n')
  if (!lines.length) return body
  return `${body}\n\n${lines.join('\n')}`
}

export function buildWhatsAppShareUrl(number, text) {
  const digits = String(number || '').replace(/\D/g, '')
  const base = digits ? `https://wa.me/${digits}` : 'https://wa.me/'
  return `${base}?text=${encodeURIComponent(String(text || ''))}`
}

export function buildXShareUrl(text, handle) {
  const params = new URLSearchParams({ text: String(text || '') })
  const via = String(handle || '')
    .trim()
    .replace(/^@+/, '')
    .replace(/[^A-Za-z0-9_]/g, '')
  if (via) params.set('via', via)
  return `https://twitter.com/intent/tweet?${params.toString()}`
}

export function buildCanvaLink(format) {
  return format === 'video' ? CANVA_LINKS.video : CANVA_LINKS.image
}

export function getSocialHandles(projectId, storage) {
  if (!projectId) return sanitizeHandlesInput({})
  const all = readMap(SOCIALS_STORAGE_KEY, storage)
  return sanitizeStoredHandles(all[projectId])
}

export function saveSocialHandles(projectId, handles, storage) {
  if (!projectId) {
    return { ok: false, reason: 'invalid', message: POST_MESSAGES.saveFailed }
  }
  const all = readMap(SOCIALS_STORAGE_KEY, storage)
  const next = { ...all, [projectId]: sanitizeStoredHandles(handles) }
  return writeMap(SOCIALS_STORAGE_KEY, next, storage)
}

function sanitizeFinalPost(raw) {
  if (!raw || typeof raw !== 'object') return null
  return {
    format: raw.format === 'video' ? 'video' : 'image',
    templateId: cleanText(raw.templateId, 60),
    caption: cleanText(raw.caption, CAPTION_LIMIT),
    finalizedAt: cleanText(raw.finalizedAt, 40),
    adUpdatedAt: cleanText(raw.adUpdatedAt, 40),
  }
}

export function getFinalPost(projectId, adId, storage) {
  if (!projectId || !adId) return null
  const all = readMap(FINAL_POSTS_STORAGE_KEY, storage)
  const projectPosts = all[projectId]
  if (!projectPosts || typeof projectPosts !== 'object') return null
  return sanitizeFinalPost(projectPosts[adId])
}

export function saveFinalPost(projectId, adId, post, storage) {
  if (!projectId || !adId) {
    return { ok: false, reason: 'invalid', message: POST_MESSAGES.saveFailed }
  }
  const clean = sanitizeFinalPost(post)
  if (!clean) {
    return { ok: false, reason: 'invalid', message: POST_MESSAGES.saveFailed }
  }
  const all = readMap(FINAL_POSTS_STORAGE_KEY, storage)
  const projectPosts =
    all[projectId] && typeof all[projectId] === 'object'
      ? { ...all[projectId] }
      : {}
  projectPosts[adId] = clean
  return writeMap(
    FINAL_POSTS_STORAGE_KEY,
    { ...all, [projectId]: projectPosts },
    storage,
  )
}

export function removeFinalPost(projectId, adId, storage) {
  if (!projectId || !adId) return { ok: true }
  const all = readMap(FINAL_POSTS_STORAGE_KEY, storage)
  const projectPosts = all[projectId]
  if (!projectPosts || typeof projectPosts !== 'object' || !(adId in projectPosts)) {
    return { ok: true }
  }
  const nextPosts = { ...projectPosts }
  delete nextPosts[adId]
  const nextAll = { ...all }
  if (Object.keys(nextPosts).length === 0) delete nextAll[projectId]
  else nextAll[projectId] = nextPosts
  return writeMap(FINAL_POSTS_STORAGE_KEY, nextAll, storage)
}

export function removeProjectFinalPosts(projectId, storage) {
  if (!projectId) return { ok: true }
  const all = readMap(FINAL_POSTS_STORAGE_KEY, storage)
  if (!(projectId in all)) return { ok: true }
  const nextAll = { ...all }
  delete nextAll[projectId]
  return writeMap(FINAL_POSTS_STORAGE_KEY, nextAll, storage)
}
