import { ApiError, apiRequest } from '../../lib/api.js'
import {
  buildPromptContext,
  isSocialInsightFilled,
  normalizeSocialInsights,
} from '../projects/model.js'

export const MIN_IDEAS = 3
export const MAX_IDEAS = 5
const MAX_REVISION_STYLE_ADS = 2

function toApiProfile(profile) {
  const social = profile?.socialLinks ?? {}
  const socialLinks = Object.fromEntries(
    ['instagram', 'facebook', 'x', 'youtube', 'website'].map((key) => [
      key,
      typeof social?.[key] === 'string' ? social[key].trim() : '',
    ]),
  )
  const socialInsights = normalizeSocialInsights(profile?.socialInsights)
    .filter(isSocialInsightFilled)
    .map((item) => ({
      platform: item.platform,
      handle: item.handle,
      profile_url: item.profileUrl,
      summary: item.summary,
      source: item.source,
      fetched_at: item.fetchedAt,
      expires_at: item.expiresAt,
    }))
  return {
    business_name: typeof profile?.businessName === 'string' ? profile.businessName : '',
    products: typeof profile?.products === 'string' ? profile.products : '',
    prices: typeof profile?.prices === 'string' ? profile.prices : '',
    tone: profile?.tone,
    language: profile?.language,
    product_link:
      typeof profile?.productLink === 'string' ? profile.productLink.trim() : '',
    product_insights:
      typeof profile?.productInsights === 'string'
        ? profile.productInsights.trim()
        : '',
    social_links: socialLinks,
    social_insights: socialInsights,
  }
}

function toApiRecentAd(ad) {
  const idea = ad?.idea ?? {}
  const content = ad?.content ?? {}
  return {
    occasion: typeof ad?.occasion === 'string' ? ad.occasion.trim() : '',
    idea: {
      title: typeof idea.title === 'string' ? idea.title.trim() : '',
      reason: typeof idea.reason === 'string' ? idea.reason.trim() : '',
    },
    content: {
      instagram_caption:
        typeof content.instagramCaption === 'string'
          ? content.instagramCaption.trim()
          : '',
      whatsapp_message:
        typeof content.whatsappMessage === 'string'
          ? content.whatsappMessage.trim()
          : '',
      video_script:
        typeof content.videoScript === 'string'
          ? content.videoScript.trim()
          : '',
      voiceover_script:
        typeof content.voiceoverScript === 'string'
          ? content.voiceoverScript.trim()
          : '',
    },
    language: ad?.language,
  }
}

function sameApiAd(left, right) {
  return (
    left.occasion === right.occasion &&
    left.idea.title === right.idea.title &&
    left.idea.reason === right.idea.reason &&
    left.content.instagram_caption === right.content.instagram_caption &&
    left.content.whatsapp_message === right.content.whatsapp_message &&
    left.content.video_script === right.content.video_script &&
    left.content.voiceover_script === right.content.voiceover_script &&
    left.language === right.language
  )
}

export function buildAdRequestBody(project, occasion) {
  const { profile, recentAds } = buildPromptContext(project)
  return {
    occasion: typeof occasion === 'string' ? occasion.trim() : '',
    profile: toApiProfile(profile),
    recent_ads: recentAds.map(toApiRecentAd),
  }
}

export function buildIdeasBody({ project, occasion, useIdeaNotes = false }) {
  const body = buildAdRequestBody(project, occasion)
  if (useIdeaNotes) body.use_idea_notes = true
  return body
}

export function buildAdContentBody({ project, occasion, idea }) {
  const context = buildAdRequestBody(project, occasion)
  return {
    ...context,
    idea: {
      title: typeof idea?.title === 'string' ? idea.title.trim() : '',
      reason: typeof idea?.reason === 'string' ? idea.reason.trim() : '',
    },
  }
}

export function buildAdRevisionBody({ project, ad, changeRequest }) {
  const { profile, recentAds } = buildPromptContext(project)
  const currentAd = toApiRecentAd(ad)
  const styleAds = recentAds
    .map(toApiRecentAd)
    .filter((item) => !sameApiAd(item, currentAd))
    .slice(0, MAX_REVISION_STYLE_ADS)
  return {
    profile: toApiProfile(profile),
    current_ad: currentAd,
    recent_ads: styleAds,
    change_request:
      typeof changeRequest === 'string' ? changeRequest.trim() : '',
  }
}

export function parseIdeasResponse(data) {
  if (data?.different_project === true) {
    return { differentProject: true, ideas: [] }
  }
  if (data?.different_project !== false) {
    throw new ApiError(
      'Sarvam returned ideas in an unexpected format. Please try again.',
      502,
    )
  }

  const rawIdeas = data?.ideas
  if (
    !Array.isArray(rawIdeas) ||
    rawIdeas.length < MIN_IDEAS ||
    rawIdeas.length > MAX_IDEAS
  ) {
    throw new ApiError(
      'Sarvam returned ideas in an unexpected format. Please try again.',
      502,
    )
  }

  return {
    differentProject: false,
    ideas: rawIdeas.map((item) => {
      const title = typeof item?.title === 'string' ? item.title.trim() : ''
      const reason = typeof item?.reason === 'string' ? item.reason.trim() : ''
      if (!title || !reason) {
        throw new ApiError(
          'Sarvam returned incomplete ideas. Please try again.',
          502,
        )
      }
      return { title, reason }
    }),
  }
}

export function parseAdContentResponse(data) {
  const fields = [
    ['instagram_caption', 'instagramCaption'],
    ['whatsapp_message', 'whatsappMessage'],
    ['video_script', 'videoScript'],
    ['voiceover_script', 'voiceoverScript'],
  ]

  const content = {}
  for (const [apiField, appField] of fields) {
    const value =
      typeof data?.[apiField] === 'string' ? data[apiField].trim() : ''
    if (!value) {
      throw new ApiError(
        'Sarvam returned the ad in an unexpected format. Please try again.',
        502,
      )
    }
    content[appField] = value
  }
  const rawDirection = data?.creative_direction
  if (rawDirection && typeof rawDirection === 'object') {
    const scenes = Array.isArray(rawDirection.video_scenes)
      ? rawDirection.video_scenes
          .map((scene) => ({
            kicker: typeof scene?.kicker === 'string' ? scene.kicker.trim() : '',
            text: typeof scene?.text === 'string' ? scene.text.trim() : '',
          }))
          .filter((scene) => scene.kicker && scene.text)
          .slice(0, 4)
      : []
    const palettes = ['cobalt', 'mint', 'amber', 'rose', 'forest']
    const layouts = ['poster', 'frame', 'split']
    const headline =
      typeof rawDirection.headline === 'string'
        ? rawDirection.headline.trim()
        : ''
    if (headline && scenes.length >= 3) {
      content.creativeDirection = {
        headline,
        subheadline:
          typeof rawDirection.subheadline === 'string'
            ? rawDirection.subheadline.trim()
            : '',
        cta: typeof rawDirection.cta === 'string' ? rawDirection.cta.trim() : '',
        palette: palettes.includes(rawDirection.palette)
          ? rawDirection.palette
          : 'cobalt',
        posterLayout: layouts.includes(rawDirection.poster_layout)
          ? rawDirection.poster_layout
          : 'poster',
        videoScenes: scenes,
      }
    }
  }
  return content
}

export async function requestLinkPreview({ url, signal } = {}) {
  return apiRequest('/api/link-preview', {
    method: 'POST',
    body: { url: typeof url === 'string' ? url.trim() : '' },
    signal,
  })
}

export async function requestSocialPreview({
  platform,
  url = '',
  manualText = '',
  signal,
} = {}) {
  return apiRequest('/api/social-preview', {
    method: 'POST',
    body: {
      platform: typeof platform === 'string' ? platform.trim() : '',
      url: typeof url === 'string' ? url.trim() : '',
      manual_text: typeof manualText === 'string' ? manualText.trim() : '',
    },
    signal,
  })
}

export async function requestIdeas({
  project,
  occasion,
  useIdeaNotes = false,
  signal,
}) {
  const data = await apiRequest('/api/ideas', {
    method: 'POST',
    body: buildIdeasBody({ project, occasion, useIdeaNotes }),
    signal,
  })
  return parseIdeasResponse(data)
}

export async function requestAdContent({ project, occasion, idea, signal }) {
  const data = await apiRequest('/api/ad-content', {
    method: 'POST',
    body: buildAdContentBody({ project, occasion, idea }),
    signal,
  })
  return parseAdContentResponse(data)
}

export async function requestAdRevision({
  project,
  ad,
  changeRequest,
  signal,
}) {
  const data = await apiRequest('/api/revise-ad', {
    method: 'POST',
    body: buildAdRevisionBody({ project, ad, changeRequest }),
    signal,
  })
  return parseAdContentResponse(data)
}

export async function requestVoiceover({ script, language, signal }) {
  const response = await apiRequest('/api/voiceover', {
    method: 'POST',
    body: { script, language },
    signal,
  })

  if (!response || typeof response.blob !== 'function') {
    throw new ApiError(
      'Sarvam returned audio in an unexpected format. Please try again.',
      502,
    )
  }

  const blob = await response.blob()
  if (!blob || blob.size === 0) {
    throw new ApiError(
      'Sarvam returned empty audio. Please try again.',
      502,
    )
  }
  return blob
}

export async function requestVideoAd({
  photo,
  overlayBlob,
  overlayBlobs = [],
  audioBlob,
  signal,
} = {}) {
  if (!photo) {
    throw new ApiError('Choose a product photo first.', 400)
  }
  const formData = new FormData()
  formData.append('photo', photo, photo.name || 'product-photo.jpg')
  const overlays = Array.isArray(overlayBlobs)
    ? overlayBlobs.filter(Boolean)
    : []
  if (overlays.length > 1) {
    overlays.slice(0, 4).forEach((blob, index) => {
      formData.append('overlays', blob, `overlay-${index + 1}.png`)
    })
  } else if (overlayBlob || overlays[0]) {
    formData.append('overlay', overlayBlob || overlays[0], 'overlay.png')
  }
  if (audioBlob) {
    formData.append('audio', audioBlob, 'voiceover.wav')
  }

  const response = await apiRequest('/api/video-ad', {
    method: 'POST',
    body: formData,
    signal,
  })
  if (!response || typeof response.blob !== 'function') {
    throw new ApiError(
      'The video came back in an unexpected format. Please try again.',
      502,
    )
  }
  const blob = await response.blob()
  if (!blob || blob.size === 0) {
    throw new ApiError('The video came back empty. Please try again.', 502)
  }
  return blob
}
