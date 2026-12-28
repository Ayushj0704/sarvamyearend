import {
  createProject,
  createSavedAd,
  validateProfile,
} from './model.js'

function validationError(errors) {
  const error = new Error('Project profile is incomplete.')
  error.name = 'ProfileValidationError'
  error.errors = errors
  return error
}

function projectNotFoundError() {
  const error = new Error('Project not found.')
  error.name = 'ProjectNotFoundError'
  return error
}

function adNotFoundError() {
  const error = new Error('Saved ad not found.')
  error.name = 'AdNotFoundError'
  return error
}

function updateProjectInStore(store, projectId, update) {
  return {
    ...store,
    projects: store.projects.map((project) =>
      project.id === projectId ? update(project) : project,
    ),
  }
}

function toIsoTimestamp(value) {
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime())
    ? new Date().toISOString()
    : date.toISOString()
}

export function findProject(store, projectId) {
  if (!projectId || !Array.isArray(store?.projects)) return null
  return store.projects.find((project) => project.id === projectId) ?? null
}

export function listProjects(store) {
  if (!Array.isArray(store?.projects)) return []
  return [...store.projects].sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
  )
}

export function addProject(store, profileInput, options = {}) {
  const project = createProject(profileInput, options)
  return {
    project,
    store: {
      ...store,
      projects: [...(Array.isArray(store?.projects) ? store.projects : []), project],
    },
  }
}

export function updateProjectProfile(
  store,
  projectId,
  profileInput,
  { now = new Date().toISOString() } = {},
) {
  const existing = findProject(store, projectId)
  if (!existing) {
    const error = new Error('Project not found.')
    error.name = 'ProjectNotFoundError'
    throw error
  }

  const check = validateProfile(profileInput)
  if (!check.valid) throw validationError(check.errors)

  const updated = {
    ...existing,
    profile: check.profile,
    updatedAt: toIsoTimestamp(now),
  }

  return {
    project: updated,
    store: {
      ...store,
      projects: store.projects.map((project) =>
        project.id === projectId ? updated : project,
      ),
    },
  }
}

export function findSavedAd(project, adId) {
  if (!adId || !Array.isArray(project?.ads)) return null
  return project.ads.find((ad) => ad.id === adId) ?? null
}

export function listSavedAds(project) {
  if (!Array.isArray(project?.ads)) return []
  return [...project.ads].sort((a, b) => {
    const aTime = Date.parse(a?.updatedAt) || 0
    const bTime = Date.parse(b?.updatedAt) || 0
    return bTime - aTime
  })
}

export function addSavedAd(
  store,
  projectId,
  adInput,
  { id, now = new Date().toISOString() } = {},
) {
  const project = findProject(store, projectId)
  if (!project) throw projectNotFoundError()

  const ad = createSavedAd(adInput, { id, now })
  const updated = {
    ...project,
    ads: [...(Array.isArray(project.ads) ? project.ads : []), ad],
    updatedAt: ad.createdAt,
  }

  return {
    ad,
    project: updated,
    store: updateProjectInStore(store, projectId, () => updated),
  }
}

export function duplicateSavedAd(
  store,
  projectId,
  adId,
  { id, now = new Date().toISOString() } = {},
) {
  const project = findProject(store, projectId)
  if (!project) throw projectNotFoundError()

  const source = findSavedAd(project, adId)
  if (!source) throw adNotFoundError()

  const ad = createSavedAd(
    {
      occasion: source.occasion,
      idea: source.idea,
      content: source.content,
      language: source.language,
      creativeDirection: source.creativeDirection,
    },
    { id, now },
  )
  const updated = {
    ...project,
    ads: [...project.ads, ad],
    updatedAt: ad.createdAt,
  }

  return {
    ad,
    project: updated,
    store: updateProjectInStore(store, projectId, () => updated),
  }
}

export function updateSavedAdContent(
  store,
  projectId,
  adId,
  contentInput,
  { now = new Date().toISOString(), language, creativeDirection } = {},
) {
  const project = findProject(store, projectId)
  if (!project) throw projectNotFoundError()

  const existing = findSavedAd(project, adId)
  if (!existing) throw adNotFoundError()

  const normalized = createSavedAd(
    {
      occasion: existing.occasion,
      idea: existing.idea,
      content: contentInput,
      language: language ?? existing.language,
      creativeDirection:
        creativeDirection !== undefined
          ? creativeDirection
          : existing.creativeDirection,
    },
    { id: existing.id, now },
  )
  const ad = {
    ...normalized,
    createdAt: existing.createdAt,
    updatedAt: normalized.updatedAt,
  }
  const updated = {
    ...project,
    ads: project.ads.map((item) => (item.id === adId ? ad : item)),
    updatedAt: ad.updatedAt,
  }

  return {
    ad,
    project: updated,
    store: updateProjectInStore(store, projectId, () => updated),
  }
}

export function deleteSavedAd(
  store,
  projectId,
  adId,
  { now = new Date().toISOString() } = {},
) {
  const project = findProject(store, projectId)
  if (!project) throw projectNotFoundError()

  const ad = findSavedAd(project, adId)
  if (!ad) throw adNotFoundError()

  const updated = {
    ...project,
    ads: project.ads.filter((item) => item.id !== adId),
    updatedAt: toIsoTimestamp(now),
  }

  return {
    ad,
    project: updated,
    store: updateProjectInStore(store, projectId, () => updated),
  }
}
