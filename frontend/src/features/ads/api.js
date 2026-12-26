import { ApiError, apiRequest } from '../../lib/api.js'
import { buildPromptContext } from '../projects/model.js'

export const MIN_IDEAS = 3
export const MAX_IDEAS = 5

export function buildAdRequestBody(project, occasion) {
  const { profile, recentAds } = buildPromptContext(project)
  return {
    occasion: typeof occasion === 'string' ? occasion.trim() : '',
    profile: {
      business_name: profile.businessName,
      products: profile.products,
      prices: profile.prices,
      tone: profile.tone,
      language: profile.language,
    },
    recent_ads: recentAds.map((ad) => ({
      occasion: ad.occasion,
      idea: {
        title: ad.idea.title,
        reason: ad.idea.reason,
      },
      content: {
        instagram_caption: ad.content.instagramCaption,
        whatsapp_message: ad.content.whatsappMessage,
        video_script: ad.content.videoScript,
        voiceover_script: ad.content.voiceoverScript,
      },
      language: ad.language,
    })),
  }
}

export function buildIdeasBody({ project, occasion }) {
  return buildAdRequestBody(project, occasion)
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
  return content
}

export async function requestIdeas({ project, occasion, signal }) {
  const data = await apiRequest('/api/ideas', {
    method: 'POST',
    body: buildIdeasBody({ project, occasion }),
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
