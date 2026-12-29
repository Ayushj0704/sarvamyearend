import { ApiError, apiRequest } from '../../lib/api.js'

const PALETTES = ['cobalt', 'mint', 'amber', 'rose', 'forest']
const LAYOUTS = ['poster', 'frame', 'split']

function cleanText(value, limit) {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').trim().slice(0, limit)
}

function directionFor(ad) {
  const direction = ad?.creativeDirection ?? {}
  const headline =
    cleanText(direction.headline, 160) ||
    cleanText(ad?.idea?.title, 160) ||
    cleanText(ad?.occasion, 160) ||
    'Your ad'
  const subheadline = cleanText(direction.subheadline, 240)
  const cta = cleanText(direction.cta, 120)
  return { direction, headline, subheadline, cta }
}

export function buildCanvaPosterSpec({
  ad,
  profile,
  templateId = 'poster',
} = {}) {
  const { direction, headline, subheadline, cta } = directionFor(ad)
  const businessName = cleanText(profile?.businessName, 80)
  const occasion = cleanText(ad?.occasion, 120)
  const title =
    cleanText(
      [businessName, occasion, 'poster'].filter(Boolean).join(' - '),
      120,
    ) || 'AutoAd poster'
  return {
    title,
    layout: LAYOUTS.includes(templateId)
      ? templateId
      : LAYOUTS.includes(direction.posterLayout)
        ? direction.posterLayout
        : 'poster',
    palette: PALETTES.includes(direction.palette)
      ? direction.palette
      : 'cobalt',
    language: cleanText(ad?.language || profile?.language, 8) || 'en',
    business_name: businessName,
    occasion,
    headline,
    subheadline,
    cta,
  }
}

export function buildCanvaVideoSpec({ ad, profile } = {}) {
  const { direction, headline, subheadline, cta } = directionFor(ad)
  const businessName = cleanText(profile?.businessName, 80)
  const occasion = cleanText(ad?.occasion, 120)
  const scenes = Array.isArray(direction.videoScenes)
    ? direction.videoScenes
    : []
  const sceneText = cleanText(scenes[0]?.text, 240)
  const title =
    cleanText(
      [businessName, occasion, 'video'].filter(Boolean).join(' - '),
      120,
    ) || 'AutoAd video'
  const fields = {
    headline,
    subheadline: subheadline || sceneText,
    cta,
    business_name: businessName,
    occasion,
  }
  return {
    title,
    fields: Object.fromEntries(
      Object.entries(fields).filter(([, value]) => Boolean(value)),
    ),
  }
}

export async function requestCanvaStatus({ signal, cache = 'no-store' } = {}) {
  return apiRequest('/api/canva/status', { signal, cache })
}

export async function startCanvaConnect({
  returnTo = '/projects',
  signal,
} = {}) {
  return apiRequest('/api/canva/oauth/start', {
    method: 'POST',
    body: { return_to: returnTo },
    signal,
  })
}

export async function disconnectCanva({ signal } = {}) {
  return apiRequest('/api/canva/disconnect', {
    method: 'POST',
    signal,
  })
}

export async function requestCanvaPosterImport({
  pngBlob,
  photoBlob,
  spec = {},
  signal,
} = {}) {
  if (!pngBlob) {
    throw new ApiError('Create the poster before opening it in Canva.', 400)
  }
  const form = new FormData()
  form.append('png', pngBlob, 'poster.png')
  form.append('spec', JSON.stringify(spec))
  if (photoBlob) {
    form.append(
      'photo',
      photoBlob,
      photoBlob.name || 'product-photo.jpg',
    )
  }
  return apiRequest('/api/canva/import/poster', {
    method: 'POST',
    body: form,
    signal,
  })
}

export async function requestCanvaVideoImport({
  videoBlob,
  spec = {},
  signal,
} = {}) {
  if (!videoBlob) {
    throw new ApiError('Create the video before opening it in Canva.', 400)
  }
  const form = new FormData()
  form.append('video', videoBlob, 'video.mp4')
  form.append('spec', JSON.stringify(spec))
  return apiRequest('/api/canva/import/video', {
    method: 'POST',
    body: form,
    signal,
  })
}
