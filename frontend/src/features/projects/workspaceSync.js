import { apiRequest } from '../../lib/api.js'

export function fetchCloudWorkspace({ signal } = {}) {
  return apiRequest('/api/workspace', { signal })
}

export function saveCloudWorkspace(store) {
  return apiRequest('/api/workspace', {
    method: 'PUT',
    body: { store },
  })
}
