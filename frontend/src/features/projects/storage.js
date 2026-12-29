/**
 * Browser localStorage persistence for AutoAd text data.
 * All functions return a result object instead of throwing on storage errors.
 */

import { createEmptyStore, normalizeStore } from './model.js'

export const STORAGE_KEY = 'autoad.data.v1'

export const STORAGE_MESSAGES = Object.freeze({
  unavailable:
    "Browser storage is unavailable. You can keep working, but changes won't be saved after you close this page.",
  corrupt:
    "Saved data couldn't be read, so AutoAd started with a clean workspace.",
  repaired:
    "Some saved data was damaged and couldn't be restored, so it was skipped.",
  full: 'Browser storage is full. Delete an old ad or project to free space, then try again.',
  invalid: 'These changes could not be saved because the data was not valid.',
  saveFailed:
    'Could not save changes in this browser. Your latest changes may be lost when you close this page.',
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

function tryWriteStore(target, store) {
  try {
    target.setItem(STORAGE_KEY, JSON.stringify(store))
  } catch {
    // Storage may be read-only or full; callers still receive the recovered store.
  }
}

/**
 * Never throws.
 * Returns { store, status, message } where status is one of:
 * 'ok' | 'empty' | 'recovered' | 'unavailable'.
 */
export function loadStore(storage) {
  const target = resolveStorage(storage)
  const fallback = (status, message) => ({
    store: createEmptyStore(),
    status,
    message,
  })

  if (!target) {
    return fallback('unavailable', STORAGE_MESSAGES.unavailable)
  }

  let stored
  try {
    stored = target.getItem(STORAGE_KEY)
  } catch {
    return fallback('unavailable', STORAGE_MESSAGES.unavailable)
  }

  if (stored === null || stored === undefined) {
    return fallback('empty', '')
  }

  let parsed
  try {
    parsed = JSON.parse(stored)
  } catch {
    const clean = createEmptyStore()
    tryWriteStore(target, clean)
    return { store: clean, status: 'recovered', message: STORAGE_MESSAGES.corrupt }
  }

  const normalized = normalizeStore(parsed)
  if (!normalized) {
    const clean = createEmptyStore()
    tryWriteStore(target, clean)
    return { store: clean, status: 'recovered', message: STORAGE_MESSAGES.corrupt }
  }
  if (normalized.changed) {
    // Persist the cleaned/migrated copy so future loads never repeat the banner.
    tryWriteStore(target, normalized.store)
    if (normalized.migratedOnly) {
      return { store: normalized.store, status: 'ok', message: '' }
    }
    return {
      store: normalized.store,
      status: 'recovered',
      message: STORAGE_MESSAGES.repaired,
    }
  }

  return { store: normalized.store, status: 'ok', message: '' }
}

/**
 * Never throws.
 * Returns { ok: true } or { ok: false, reason, message }
 * where reason is one of: 'unavailable' | 'quota' | 'invalid' | 'unknown'.
 */
export function saveStore(store, storage) {
  const target = resolveStorage(storage)
  if (!target) {
    return {
      ok: false,
      reason: 'unavailable',
      message: STORAGE_MESSAGES.unavailable,
    }
  }

  let normalized
  try {
    normalized = normalizeStore(store)
  } catch {
    normalized = null
  }
  if (!normalized || normalized.changed) {
    return {
      ok: false,
      reason: 'invalid',
      message: STORAGE_MESSAGES.invalid,
    }
  }

  try {
    target.setItem(STORAGE_KEY, JSON.stringify(normalized.store))
    return { ok: true }
  } catch (error) {
    if (isQuotaExceeded(error)) {
      return { ok: false, reason: 'quota', message: STORAGE_MESSAGES.full }
    }
    return {
      ok: false,
      reason: 'unknown',
      message: STORAGE_MESSAGES.saveFailed,
    }
  }
}
