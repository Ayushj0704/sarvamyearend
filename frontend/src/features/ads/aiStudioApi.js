import { ApiError, apiRequest } from '../../lib/api.js'
import { normalizeLogoDataUrl } from '../projects/logo.js'

function clean(value, limit) {
  return typeof value === 'string'
    ? value.replace(/\s+/g, ' ').trim().slice(0, limit)
    : ''
}

function socialContext(profile) {
  const insights = Array.isArray(profile?.socialInsights)
    ? profile.socialInsights
    : []
  const lines = []
  for (const insight of insights) {
    if (!insight) continue
    const parts = []
    if (insight.handle) parts.push(`handle ${insight.handle}`)
    if (insight.summary) parts.push(insight.summary)
    if (parts.length) lines.push(`${insight.platform || 'social'}: ${parts.join(' - ')}`)
  }
  const links = profile?.socialLinks ?? {}
  for (const [key, value] of Object.entries(links)) {
    if (typeof value === 'string' && value.trim()) {
      lines.push(`${key}: ${value.trim()}`)
    }
  }
  return lines.join('\n').slice(0, 1200)
}

export function buildAiPosterBody({ ad, profile, route = '', idempotencyKey = '' } = {}) {
  const direction = ad?.creativeDirection ?? {}
  const headline =
    clean(direction.headline, 160) ||
    clean(ad?.idea?.title, 160) ||
    clean(ad?.occasion, 160) ||
    'Your ad'
  const subheadline =
    clean(direction.subheadline, 240) ||
    clean(ad?.idea?.reason, 240) ||
    clean(ad?.content?.instagramCaption, 240)
  return {
    business_name: clean(profile?.businessName, 80) || 'Your business',
    products: clean(profile?.products, 1200),
    prices: clean(profile?.prices, 500),
    tone: profile?.tone || 'friendly',
    language: ad?.language || profile?.language || 'en',
    occasion: clean(ad?.occasion, 500),
    headline,
    subheadline,
    cta: clean(direction.cta, 120) || 'Shop now',
    palette: direction.palette || 'cobalt',
    poster_layout: direction.posterLayout || 'poster',
    product_link: clean(profile?.productLink, 500),
    product_insights: clean(profile?.productInsights, 2000),
    social_context: socialContext(profile),
    logo_data_url: normalizeLogoDataUrl(profile?.logoDataUrl),
    project_id: clean(ad?.projectId, 120),
    ad_id: clean(ad?.id, 120),
    route: clean(route, 120),
    idempotency_key: clean(idempotencyKey, 120),
  }
}

export function buildLocalPosterPrompt({ ad, profile } = {}) {
  const body = buildAiPosterBody({ ad, profile })
  const lines = [
    'Create ONE finished social media advertising poster as a single flat square image.',
    `Art direction: ${body.poster_layout} editorial layout with generous margins and a clear headline to CTA reading order.`,
    `Colour direction: ${body.palette}. Warm editorial craft, crisp shapes, real depth, subtle paper grain.`,
    `Language for every visible word: ${body.language}.`,
    '',
    'Render these exact words legibly and do not translate or rewrite them:',
    `- Headline: "${body.headline}"`,
  ]
  if (body.subheadline) lines.push(`- Supporting line: "${body.subheadline}"`)
  if (body.cta) lines.push(`- Call to action: "${body.cta}"`)
  lines.push(`- Business name: "${body.business_name}"`)
  if (body.logo_data_url) {
    lines.push('')
    lines.push('Brand logo: attach the uploaded business logo as the brand mark. Do not redraw or alter it.')
  }
  lines.push('')
  lines.push('Business facts. Never invent offers, prices, awards or claims:')
  if (body.products) lines.push(`- Products: ${body.products}`)
  if (body.prices) lines.push(`- Real prices if shown: ${body.prices}`)
  if (body.occasion) lines.push(`- Campaign moment: ${body.occasion}`)
  if (body.product_insights) lines.push(`- Product page notes: ${body.product_insights}`)
  if (body.social_context) lines.push(`- Social context: ${body.social_context}`)
  lines.push('')
  lines.push('Strict rules:')
  lines.push('- Include only the visible text listed above. No watermarks, UI chrome, extra slogans or gibberish.')
  lines.push('- Spell every word correctly in the requested script and keep text comfortably inside safe margins.')
  lines.push('- Make the product feel tangible and specific to this business. Avoid generic stock-photo scenes.')
  lines.push('- Output a polished final artwork, not a mockup or a collage of options.')
  return lines.join('\n')
}

export function normalizeAiStatus(data) {
  const imageConfigured =
    typeof data?.image_configured === 'boolean'
      ? data.image_configured
      : Boolean(data?.treg_configured)
  return {
    tregConfigured: Boolean(data?.treg_configured),
    imageConfigured,
    imageProvider:
      typeof data?.image_provider === 'string' ? data.image_provider : 'none',
    supabaseConfigured: Boolean(data?.supabase_configured),
    databaseConfigured: Boolean(data?.database_configured),
    imageModel: typeof data?.image_model === 'string' ? data.image_model : '',
    imageRetryModel:
      typeof data?.image_retry_model === 'string' ? data.image_retry_model : '',
    imageRetryAltModel:
      typeof data?.image_retry_alt_model === 'string'
        ? data.image_retry_alt_model
        : '',
    imageMaxCostUsd:
      typeof data?.image_max_cost_usd === 'string'
        ? data.image_max_cost_usd
        : '',
    imageRetryMaxCostUsd:
      typeof data?.image_retry_max_cost_usd === 'string'
        ? data.image_retry_max_cost_usd
        : '',
    imageRetryAltMaxCostUsd:
      typeof data?.image_retry_alt_max_cost_usd === 'string'
        ? data.image_retry_alt_max_cost_usd
        : '',
    mediaBucket: typeof data?.media_bucket === 'string' ? data.media_bucket : '',
    message: typeof data?.message === 'string' ? data.message : '',
  }
}

export function requestAiStatus({ signal } = {}) {
  return apiRequest('/api/ai/status', { signal }).then(normalizeAiStatus)
}

export function requestAiPoster(body, { signal } = {}) {
  return apiRequest('/api/ai-poster', {
    method: 'POST',
    body,
    signal,
  })
}

export function requestLinkContext({ url, signal } = {}) {
  return apiRequest('/api/context/link', {
    method: 'POST',
    body: { url: typeof url === 'string' ? url.trim() : '' },
    signal,
  })
}

export async function requestBetaVideo({
  frameBlob,
  audioBlob,
  signal,
} = {}) {
  if (!frameBlob) {
    throw new ApiError(
      'Generate an AI poster first, then create the beta video.',
      400,
    )
  }
  const form = new FormData()
  form.append('frame', frameBlob, 'ai-poster.png')
  if (audioBlob) {
    form.append('audio', audioBlob, 'voiceover.wav')
  }
  const response = await apiRequest('/api/beta-video', {
    method: 'POST',
    body: form,
    signal,
  })
  if (!response || typeof response.blob !== 'function') {
    throw new ApiError(
      'The beta video came back in an unexpected format. Please try again.',
      502,
    )
  }
  const blob = await response.blob()
  if (!blob || blob.size === 0) {
    throw new ApiError('The beta video came back empty. Please try again.', 502)
  }
  return blob
}

export function base64ToBlob(base64, mimeType = 'image/png') {
  if (typeof base64 !== 'string' || !base64.trim()) {
    throw new ApiError('The generated poster did not include image data.', 502)
  }
  let binary
  try {
    binary = atob(base64)
  } catch {
    throw new ApiError('The generated poster data could not be read.', 502)
  }
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return new Blob([bytes], { type: mimeType || 'image/png' })
}
