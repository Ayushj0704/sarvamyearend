/**
 * Client-side logo validation and compression for project profiles.
 * Logos are stored as compact data URLs with the project, then uploaded to
 * private media storage only while a Treg poster request is running.
 */

export const LOGO_DATA_URL_LIMIT = 400_000
export const MAX_LOGO_FILE_BYTES = 5 * 1024 * 1024
export const LOGO_ACCEPT = 'image/png,image/jpeg,image/webp'

const LOGO_MIME_TYPES = Object.freeze([
  'image/png',
  'image/jpeg',
  'image/webp',
])

const LOGO_DATA_URL_RE =
  /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/

export function isValidLogoDataUrl(value) {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= LOGO_DATA_URL_LIMIT &&
    LOGO_DATA_URL_RE.test(value)
  )
}

export function normalizeLogoDataUrl(value) {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  return isValidLogoDataUrl(trimmed) ? trimmed : ''
}

export function logoFileError(file) {
  if (!file || typeof file !== 'object') {
    return 'Choose a logo image first.'
  }
  const type = typeof file.type === 'string' ? file.type.toLowerCase() : ''
  if (!LOGO_MIME_TYPES.includes(type)) {
    return 'Choose a PNG, JPG or WebP logo image.'
  }
  const size = Number(file.size) || 0
  if (size <= 0) {
    return 'That logo file is empty. Choose another image.'
  }
  if (size > MAX_LOGO_FILE_BYTES) {
    return 'Choose a logo image under 5 MB.'
  }
  return ''
}

export function fitLogoDimensions(width, height, maxEdge = 512) {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return null
  }
  const edge = Math.max(1, Number(maxEdge) || 512)
  const scale = Math.min(1, edge / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(new Error('read-failed'))
    reader.readAsDataURL(file)
  })
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('decode-failed'))
    image.src = source
  })
}

async function compressLogo(source) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return isValidLogoDataUrl(source) ? source : ''
  }
  const image = await loadImage(source)
  const width = Number(image.naturalWidth || image.width) || 0
  const height = Number(image.naturalHeight || image.height) || 0
  if (!width || !height) return ''

  const attempts = [
    { edge: 512, mime: 'image/webp', quality: 0.9 },
    { edge: 512, mime: 'image/webp', quality: 0.76 },
    { edge: 384, mime: 'image/webp', quality: 0.8 },
    { edge: 320, mime: 'image/webp', quality: 0.72 },
    { edge: 256, mime: 'image/png' },
    { edge: 192, mime: 'image/png' },
  ]

  for (const attempt of attempts) {
    const size = fitLogoDimensions(width, height, attempt.edge)
    if (!size) continue
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const context = canvas.getContext('2d')
    if (!context) continue
    context.clearRect(0, 0, size.width, size.height)
    context.imageSmoothingEnabled = true
    if ('imageSmoothingQuality' in context) {
      context.imageSmoothingQuality = 'high'
    }
    context.drawImage(image, 0, 0, size.width, size.height)
    const dataUrl =
      attempt.mime === 'image/png'
        ? canvas.toDataURL('image/png')
        : canvas.toDataURL(attempt.mime, attempt.quality)
    if (isValidLogoDataUrl(dataUrl)) return dataUrl
  }
  return ''
}

export async function prepareLogoFile(file) {
  const error = logoFileError(file)
  if (error) throw new Error(error)
  let source = ''
  try {
    source = await readFileAsDataUrl(file)
  } catch {
    throw new Error('Could not read that logo image. Choose another file.')
  }
  if (!source.startsWith('data:image/')) {
    throw new Error('Choose a PNG, JPG or WebP logo image.')
  }
  const compressed = normalizeLogoDataUrl(
    await compressLogo(source).catch(() => ''),
  )
  if (!compressed) {
    throw new Error(
      'That logo could not be prepared. Choose a smaller or simpler PNG, JPG or WebP image.',
    )
  }
  return compressed
}
