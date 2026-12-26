import { createProject, validateProfile } from './model.js'

function validationError(errors) {
  const error = new Error('Project profile is incomplete.')
  error.name = 'ProfileValidationError'
  error.errors = errors
  return error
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
