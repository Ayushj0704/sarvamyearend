export const SPLASH_STORAGE_KEY = 'autoad:splash-seen:v1'

export function shouldShowBrandSplash() {
  if (typeof window === 'undefined') return false
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return false
  }
  try {
    if (window.sessionStorage.getItem(SPLASH_STORAGE_KEY)) return false
  } catch {
    // If session storage is unavailable, still allow the splash once for this load.
  }
  return true
}
