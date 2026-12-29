/**
 * Data definitions for AutoAd projects and saved (finalised) ads.
 *
 * Stored shape:
 * {
 *   version: 1,
 *   projects: [{
 *     id, createdAt, updatedAt,
 *     profile: { businessName, products, prices, tone, language },
 *     ads: [{
 *       id, createdAt, updatedAt,
 *       occasion,
 *       idea: { title, reason },
 *       content: { instagramCaption, whatsappMessage, videoScript, voiceoverScript },
 *       language
 *     }]
 *   }]
 * }
 */

import { normalizeLogoDataUrl } from './logo.js'

export const DATA_VERSION = 1

export const LANGUAGES = Object.freeze([
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'bn', label: 'বাংলা' },
  { code: 'gu', label: 'ગુજરાતી' },
  { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'ml', label: 'മലയാളം' },
  { code: 'mr', label: 'मराठी' },
  { code: 'od', label: 'ଓଡ଼ିଆ' },
  { code: 'pa', label: 'ਪੰਜਾਬੀ' },
  { code: 'ta', label: 'தமிழ்' },
  { code: 'te', label: 'తెలుగు' },
  { code: 'mai', label: 'मैथिली' },
])
export const LANGUAGE_CODES = Object.freeze(LANGUAGES.map((item) => item.code))
export const DEFAULT_LANGUAGE = 'en'
export const VOICE_LANGUAGE_CODES = Object.freeze(
  LANGUAGE_CODES.filter((code) => code !== 'mai'),
)
export function supportsVoiceover(code) {
  return VOICE_LANGUAGE_CODES.includes(code)
}

export const TONES = Object.freeze([
  { value: 'friendly', label: 'Friendly & warm' },
  { value: 'playful', label: 'Playful & fun' },
  { value: 'festive', label: 'Festive & lively' },
  { value: 'premium', label: 'Premium & polished' },
  { value: 'simple', label: 'Simple & direct' },
])
export const TONE_VALUES = Object.freeze(TONES.map((item) => item.value))
export const DEFAULT_TONE = 'friendly'

export const PROFILE_LIMITS = Object.freeze({
  businessName: 2000,
  products: 20000,
  prices: 10000,
  productLink: 4000,
  productInsights: 20000,
  socialLink: 2000,
  socialInsightHandle: 500,
  socialInsightSummary: 10000,
  socialInsightUrl: 2000,
})

export const SOCIAL_INSIGHT_PLATFORMS = Object.freeze([
  { key: 'instagram', label: 'Instagram' },
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'x', label: 'X' },
  { key: 'tiktok', label: 'TikTok' },
])
export const SOCIAL_INSIGHT_PLATFORM_KEYS = Object.freeze(
  SOCIAL_INSIGHT_PLATFORMS.map((platform) => platform.key),
)
export const SOCIAL_INSIGHT_SOURCES = Object.freeze([
  'manual',
  'blocked_platform_fallback',
  'oauth',
  'provider',
])
export const SOCIAL_INSIGHT_TTL_MS = 7 * 24 * 60 * 60 * 1000
export const SOCIAL_INSIGHT_SOURCE_LABELS = Object.freeze({
  manual: 'Manual entry',
  blocked_platform_fallback: 'Manual fallback from link',
  oauth: 'Official platform OAuth',
  provider: 'Enrichment provider',
})

export const AD_LIMITS = Object.freeze({
  occasion: 10000,
  changeRequest: 10000,
  ideaTitle: 1000,
  ideaReason: 4000,
  contentPiece: 50000,
})

// Only the profile and the most recent 3 finalised ads are ever sent to the model.
export const PROMPT_HISTORY_LIMIT = 3

export function getLanguageLabel(code) {
  return LANGUAGES.find((language) => language.code === code)?.label ?? code
}

export function getToneLabel(value) {
  return TONES.find((tone) => tone.value === value)?.label ?? value
}

const isRecord = (value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const stableStringify = (value) => {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`
  }
  if (isRecord(value)) {
    const entries = Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
    return `{${entries.join(',')}}`
  }
  return JSON.stringify(value) ?? 'undefined'
}

const asText = (value) => (typeof value === 'string' ? value.trim() : '')

const clipText = (value, maxLength) => {
  const text = asText(value)
  return text.length > maxLength ? text.slice(0, maxLength).trimEnd() : text
}

const asId = (value) => {
  const id = asText(value)
  return id && id.length <= 120 ? id : ''
}

const toIsoDate = (value, fallback) => {
  if (typeof value !== 'string' && typeof value !== 'number') return fallback
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? fallback : date.toISOString()
}

export function createId(prefix = 'id') {
  const uuid = globalThis.crypto?.randomUUID?.()
  const suffix =
    uuid ??
    `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
  return `${prefix}_${suffix}`
}

export function createEmptyProfile() {
  return {
    businessName: '',
    products: '',
    prices: '',
    tone: DEFAULT_TONE,
    language: DEFAULT_LANGUAGE,
    productLink: '',
    productInsights: '',
    socialLinks: createEmptySocialLinks(),
    socialInsights: createEmptySocialInsights(),
  }
}

export function createEmptySocialLinks() {
  return {
    instagram: '',
    facebook: '',
    x: '',
    youtube: '',
    website: '',
  }
}

export function createEmptySocialInsights() {
  return SOCIAL_INSIGHT_PLATFORMS.map(({ key }) => ({
    platform: key,
    handle: '',
    profileUrl: '',
    summary: '',
    source: 'manual',
    fetchedAt: '',
    expiresAt: '',
  }))
}

export function normalizeSocialInsights(input) {
  const byPlatform = new Map()
  let items = []
  if (Array.isArray(input)) {
    items = input.map((item) => [item?.platform, item])
  } else if (isRecord(input)) {
    // Accept a platform-keyed map as a tolerant import shape.
    items = Object.entries(input).map(([key, item]) => [
      isRecord(item) && item.platform ? item.platform : key,
      item,
    ])
  }

  for (const [rawPlatform, rawItem] of items) {
    if (!isRecord(rawItem)) continue
    const platform = asText(rawPlatform ?? rawItem.platform).toLowerCase()
    if (!SOCIAL_INSIGHT_PLATFORM_KEYS.includes(platform)) continue
    if (byPlatform.has(platform)) continue
    const rawSource = asText(rawItem.source)
    byPlatform.set(platform, {
      platform,
      handle: clipText(rawItem.handle, PROFILE_LIMITS.socialInsightHandle),
      profileUrl: clipText(
        rawItem.profileUrl ?? rawItem.profile_url,
        PROFILE_LIMITS.socialInsightUrl,
      ),
      summary: clipText(rawItem.summary, PROFILE_LIMITS.socialInsightSummary),
      source: SOCIAL_INSIGHT_SOURCES.includes(rawSource) ? rawSource : 'manual',
      fetchedAt: toIsoDate(
        rawItem.fetchedAt ?? rawItem.fetched_at,
        '',
      ),
      expiresAt: toIsoDate(
        rawItem.expiresAt ?? rawItem.expires_at,
        '',
      ),
    })
  }

  return SOCIAL_INSIGHT_PLATFORMS.map(
    ({ key }) =>
      byPlatform.get(key) ?? {
        platform: key,
        handle: '',
        profileUrl: '',
        summary: '',
        source: 'manual',
        fetchedAt: '',
        expiresAt: '',
      },
  )
}

export function isSocialInsightFilled(insight) {
  return Boolean(
    insight &&
      (asText(insight.summary) ||
        asText(insight.handle) ||
        asText(insight.profileUrl)),
  )
}

export function isSocialInsightStale(insight, now = Date.now()) {
  if (!insight?.expiresAt) return false
  const expiry = Date.parse(insight.expiresAt)
  if (Number.isNaN(expiry)) return false
  return expiry <= Number(now)
}

export function socialInsightSourceLabel(insight) {
  return (
    SOCIAL_INSIGHT_SOURCE_LABELS[insight?.source] ??
    SOCIAL_INSIGHT_SOURCE_LABELS.manual
  )
}

function normalizeSocialLinks(input) {
  const raw = isRecord(input) ? input : {}
  return {
    instagram: clipText(raw.instagram, PROFILE_LIMITS.socialLink),
    facebook: clipText(raw.facebook, PROFILE_LIMITS.socialLink),
    x: clipText(raw.x, PROFILE_LIMITS.socialLink),
    youtube: clipText(raw.youtube, PROFILE_LIMITS.socialLink),
    website: clipText(raw.website, PROFILE_LIMITS.socialLink),
  }
}

export function normalizeCreativeDirection(input) {
  if (!isRecord(input)) return null
  const headline = clipText(input.headline, 120)
  if (!headline) return null
  const palettes = ['cobalt', 'mint', 'amber', 'rose', 'forest']
  const layouts = ['poster', 'frame', 'split']
  const scenes = Array.isArray(input.videoScenes)
    ? input.videoScenes
    : Array.isArray(input.video_scenes)
      ? input.video_scenes
      : []
  const videoScenes = scenes
    .map((scene) => ({
      kicker: clipText(scene?.kicker, 40),
      text: clipText(scene?.text, 180),
    }))
    .filter((scene) => scene.kicker && scene.text)
    .slice(0, 4)
  if (videoScenes.length < 3) return null
  return {
    headline,
    subheadline: clipText(input.subheadline, 240),
    cta: clipText(input.cta, 100),
    palette: palettes.includes(input.palette) ? input.palette : 'cobalt',
    posterLayout: layouts.includes(input.posterLayout)
      ? input.posterLayout
      : layouts.includes(input.poster_layout)
        ? input.poster_layout
        : 'poster',
    videoScenes,
  }
}

/**
 * Strict validation for the project setup form.
 * Returns field-level errors and the cleaned profile when valid.
 */
export function validateProfile(input) {
  const raw = isRecord(input) ? input : {}
  const businessName = asText(raw.businessName)
  const products = asText(raw.products)
  const prices = asText(raw.prices)
  const tone = asText(raw.tone)
  const language = asText(raw.language)
  const productLink = asText(raw.productLink)
  const productInsights = asText(raw.productInsights)
  const logoDataUrl = normalizeLogoDataUrl(raw.logoDataUrl)
  const socialLinks = normalizeSocialLinks(raw.socialLinks)
  const socialInsights = normalizeSocialInsights(raw.socialInsights)
  const errors = {}

  if (!businessName) {
    errors.businessName = 'Enter your business name.'
  } else if (businessName.length > PROFILE_LIMITS.businessName) {
    errors.businessName = `Keep your business name under ${PROFILE_LIMITS.businessName} characters.`
  }

  if (!products) {
    errors.products = 'List at least one product or service.'
  } else if (products.length > PROFILE_LIMITS.products) {
    errors.products = `Keep products under ${PROFILE_LIMITS.products} characters.`
  }

  if (prices.length > PROFILE_LIMITS.prices) {
    errors.prices = `Keep prices under ${PROFILE_LIMITS.prices} characters.`
  }

  if (productLink.length > PROFILE_LIMITS.productLink) {
    errors.productLink = `Keep the product link under ${PROFILE_LIMITS.productLink} characters.`
  } else if (productLink && !/^https?:\/\//i.test(productLink)) {
    errors.productLink = 'Start the link with http:// or https://.'
  }
  if (productInsights.length > PROFILE_LIMITS.productInsights) {
    errors.productInsights = `Keep product details under ${PROFILE_LIMITS.productInsights} characters.`
  }
  if (
    raw.logoDataUrl !== undefined &&
    raw.logoDataUrl !== null &&
    String(raw.logoDataUrl).trim() &&
    !logoDataUrl
  ) {
    errors.logoDataUrl =
      'Upload a PNG, JPG or WebP logo under 300 KB, or remove the logo.'
  }
  for (const value of Object.values(socialLinks)) {
    if (value.length > PROFILE_LIMITS.socialLink) {
      errors.socialLinks = 'Keep each social link under 300 characters.'
      break
    }
  }
  const rawSocialInsights = Array.isArray(raw.socialInsights)
    ? raw.socialInsights
    : []
  for (const item of rawSocialInsights) {
    if (!isRecord(item)) continue
    const rawSummary = asText(item.summary)
    const rawHandle = asText(item.handle)
    const rawUrl = asText(item.profileUrl ?? item.profile_url)
    if (rawSummary.length > PROFILE_LIMITS.socialInsightSummary) {
      errors.socialInsights = `Keep each social insight under ${PROFILE_LIMITS.socialInsightSummary} characters.`
      break
    }
    if (rawHandle.length > PROFILE_LIMITS.socialInsightHandle) {
      errors.socialInsights = `Keep each social handle under ${PROFILE_LIMITS.socialInsightHandle} characters.`
      break
    }
    if (rawUrl.length > PROFILE_LIMITS.socialInsightUrl) {
      errors.socialInsights = `Keep each social profile link under ${PROFILE_LIMITS.socialInsightUrl} characters.`
      break
    }
    if (rawUrl && !/^https?:\/\//i.test(rawUrl)) {
      errors.socialInsights = 'Start each social profile link with http:// or https://.'
      break
    }
  }

  if (!TONE_VALUES.includes(tone)) {
    errors.tone = 'Choose a tone for your business.'
  }

  if (!LANGUAGE_CODES.includes(language)) {
    errors.language = 'Choose a language for your ads.'
  }

  const valid = Object.keys(errors).length === 0
  return {
    valid,
    errors,
    profile: valid
      ? {
          businessName,
          products,
          prices,
          tone,
          language,
          productLink,
          productInsights,
          ...(logoDataUrl ? { logoDataUrl } : {}),
          socialLinks,
          socialInsights,
        }
      : null,
  }
}

export function isProfileComplete(profile) {
  return validateProfile(profile).valid
}

/**
 * Tolerant profile cleanup for data loaded from storage.
 * Missing or unsupported choices fall back to safe defaults.
 */
export function normalizeProfile(input) {
  const raw = isRecord(input) ? input : {}
  const logoDataUrl = normalizeLogoDataUrl(raw.logoDataUrl)
  return {
    businessName: clipText(raw.businessName, PROFILE_LIMITS.businessName),
    products: clipText(raw.products, PROFILE_LIMITS.products),
    prices: clipText(raw.prices, PROFILE_LIMITS.prices),
    tone: TONE_VALUES.includes(raw.tone) ? raw.tone : DEFAULT_TONE,
    language: LANGUAGE_CODES.includes(raw.language)
      ? raw.language
      : DEFAULT_LANGUAGE,
    productLink: clipText(raw.productLink, PROFILE_LIMITS.productLink),
    productInsights: clipText(raw.productInsights, PROFILE_LIMITS.productInsights),
    ...(logoDataUrl ? { logoDataUrl } : {}),
    socialLinks: normalizeSocialLinks(raw.socialLinks),
    socialInsights: normalizeSocialInsights(raw.socialInsights),
  }
}

function normalizeContent(input) {
  const raw = isRecord(input) ? input : {}
  return {
    instagramCaption: clipText(
      raw.instagramCaption,
      AD_LIMITS.contentPiece,
    ),
    whatsappMessage: clipText(raw.whatsappMessage, AD_LIMITS.contentPiece),
    videoScript: clipText(raw.videoScript, AD_LIMITS.contentPiece),
    voiceoverScript: clipText(raw.voiceoverScript, AD_LIMITS.contentPiece),
  }
}

function normalizeIdea(input) {
  const raw = isRecord(input) ? input : {}
  return {
    title: clipText(raw.title, AD_LIMITS.ideaTitle),
    reason: clipText(raw.reason, AD_LIMITS.ideaReason),
  }
}

export function createEmptyContent() {
  return {
    instagramCaption: '',
    whatsappMessage: '',
    videoScript: '',
    voiceoverScript: '',
  }
}

export function createEmptyStore() {
  return { version: DATA_VERSION, projects: [] }
}

export function createProject(
  profileInput,
  { id = createId('prj'), now = new Date().toISOString() } = {},
) {
  const check = validateProfile(profileInput)
  if (!check.valid) {
    const error = new Error('Project profile is incomplete.')
    error.name = 'ProfileValidationError'
    error.errors = check.errors
    throw error
  }

  const timestamp = toIsoDate(now, new Date().toISOString())
  return {
    id: asId(id) || createId('prj'),
    createdAt: timestamp,
    updatedAt: timestamp,
    profile: check.profile,
    ads: [],
  }
}

/**
 * Tolerant cleanup of one saved ad. Returns null when the record is unusable.
 */
export function normalizeSavedAd(
  input,
  now = new Date().toISOString(),
) {
  if (!isRecord(input)) return null

  const id = asId(input.id)
  const occasion = clipText(input.occasion, AD_LIMITS.occasion)
  if (!id || !occasion) return null

  const content = normalizeContent(input.content)
  if (!Object.values(content).some(Boolean)) return null

  const fallbackNow = toIsoDate(now, new Date().toISOString())
  const createdAt = toIsoDate(input.createdAt, fallbackNow)
  const updatedAt = toIsoDate(input.updatedAt, createdAt)

  return {
    id,
    createdAt,
    updatedAt,
    occasion,
    idea: normalizeIdea(input.idea),
    content,
    language: LANGUAGE_CODES.includes(input.language)
      ? input.language
      : DEFAULT_LANGUAGE,
    creativeDirection: normalizeCreativeDirection(input.creativeDirection),
  }
}

export function createSavedAd(
  input,
  { id = createId('ad'), now = new Date().toISOString() } = {},
) {
  const raw = isRecord(input) ? input : {}
  const occasion = clipText(raw.occasion, AD_LIMITS.occasion)
  if (!occasion) {
    throw new Error('An ad needs an occasion before it can be saved.')
  }

  const content = normalizeContent(raw.content)
  if (!Object.values(content).some(Boolean)) {
    throw new Error('An ad needs at least one piece of content before it can be saved.')
  }

  const timestamp = toIsoDate(now, new Date().toISOString())
  return {
    id: asId(id) || createId('ad'),
    createdAt: timestamp,
    updatedAt: timestamp,
    occasion,
    idea: normalizeIdea(raw.idea),
    content,
    language: LANGUAGE_CODES.includes(raw.language)
      ? raw.language
      : DEFAULT_LANGUAGE,
    creativeDirection: normalizeCreativeDirection(raw.creativeDirection),
  }
}

/**
 * Tolerant cleanup of one project. Returns null when the project is unusable.
 */
export function normalizeProject(input, now = new Date().toISOString()) {
  if (!isRecord(input)) return null

  const id = asId(input.id)
  if (!id) return null

  const profile = normalizeProfile(input.profile)
  if (!profile.businessName || !profile.products) return null

  const fallbackNow = toIsoDate(now, new Date().toISOString())
  const createdAt = toIsoDate(input.createdAt, fallbackNow)
  const updatedAt = toIsoDate(input.updatedAt, createdAt)

  const ads = []
  const seenAdIds = new Set()
  for (const rawAd of Array.isArray(input.ads) ? input.ads : []) {
    const ad = normalizeSavedAd(rawAd, fallbackNow)
    if (!ad || seenAdIds.has(ad.id)) continue
    seenAdIds.add(ad.id)
    ads.push(ad)
  }

  return { id, createdAt, updatedAt, profile, ads }
}

function hasOnlySchemaMigrations(input, store) {
  if (input.projects.length !== store.projects.length) return false
  for (let i = 0; i < input.projects.length; i += 1) {
    const rawPrj = input.projects[i]
    const cleanPrj = store.projects[i]
    if (!isRecord(rawPrj) || rawPrj.id !== cleanPrj.id) return false
    const rawProfile = isRecord(rawPrj.profile) ? rawPrj.profile : null
    if (!rawProfile) return false
    if (
      rawProfile.businessName !== cleanPrj.profile.businessName ||
      rawProfile.products !== cleanPrj.profile.products
    ) {
      return false
    }
    if (
      rawProfile.logoDataUrl !== undefined &&
      rawProfile.logoDataUrl !== null &&
      String(rawProfile.logoDataUrl).trim() !== '' &&
      rawProfile.logoDataUrl !== cleanPrj.profile.logoDataUrl
    ) {
      return false
    }
    if (rawPrj.ads !== undefined && !Array.isArray(rawPrj.ads)) return false
    const rawAds = Array.isArray(rawPrj.ads) ? rawPrj.ads : []
    if (rawAds.length !== cleanPrj.ads.length) return false
    for (let j = 0; j < rawAds.length; j += 1) {
      const rawAd = rawAds[j]
      const cleanAd = cleanPrj.ads[j]
      if (!isRecord(rawAd) || rawAd.id !== cleanAd.id) return false
      if (rawAd.occasion !== cleanAd.occasion) return false
    }
    if (
      rawProfile.tone !== undefined &&
      rawProfile.tone !== cleanPrj.profile.tone
    ) {
      return false
    }
    if (
      rawProfile.language !== undefined &&
      rawProfile.language !== cleanPrj.profile.language
    ) {
      return false
    }
    if (
      rawProfile.prices !== undefined &&
      rawProfile.prices !== cleanPrj.profile.prices
    ) {
      return false
    }
  }
  return true
}

/**
 * Tolerant cleanup of the whole store.
 * Returns null when the stored value is not a usable AutoAd store.
 */
export function normalizeStore(input, { now = new Date().toISOString() } = {}) {
  if (
    !isRecord(input) ||
    input.version !== DATA_VERSION ||
    !Array.isArray(input.projects)
  ) {
    return null
  }

  const projects = []
  const seenProjectIds = new Set()
  for (const rawProject of input.projects) {
    const project = normalizeProject(rawProject, now)
    if (!project || seenProjectIds.has(project.id)) continue
    seenProjectIds.add(project.id)
    projects.push(project)
  }

  const store = { version: DATA_VERSION, projects }
  const changed = stableStringify(store) !== stableStringify(input)
  const migratedOnly = changed ? hasOnlySchemaMigrations(input, store) : false
  return {
    store,
    changed,
    ...(migratedOnly ? { migratedOnly: true } : {}),
  }
}

/**
 * The only project data that should be sent to the model:
 * the profile plus the last 2-3 finalised ads (3 by default, never more).
 */
export function buildPromptContext(project, limit = PROMPT_HISTORY_LIMIT) {
  const requestedLimit = Number.isFinite(limit)
    ? Math.trunc(limit)
    : PROMPT_HISTORY_LIMIT
  const safeLimit = Math.max(
    0,
    Math.min(PROMPT_HISTORY_LIMIT, requestedLimit),
  )

  const profile = normalizeProfile(project?.profile)
  const now = new Date().toISOString()
  const ads = (Array.isArray(project?.ads) ? project.ads : [])
    .map((ad) => normalizeSavedAd(ad, now))
    .filter(Boolean)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))

  return {
    profile,
    recentAds: ads.slice(0, safeLimit).map((ad) => ({
      occasion: ad.occasion,
      idea: { title: ad.idea.title, reason: ad.idea.reason },
      content: { ...ad.content },
      language: ad.language,
    })),
  }
}
