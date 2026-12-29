export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function readErrorMessage(response) {
  const fallback = `Request failed (${response.status}). Please try again.`
  const contentType = response.headers.get('content-type') || ''

  if (contentType.includes('application/json')) {
    try {
      const data = await response.json()
      if (typeof data?.detail === 'string' && data.detail.trim()) {
        return data.detail
      }
      if (Array.isArray(data?.detail)) {
        const first = data.detail.find(
          (item) => typeof item?.msg === 'string' && item.msg.trim(),
        )
        if (first) return first.msg
      }
    } catch {
      return fallback
    }
  }

  return fallback
}

/**
 * Single fetch wrapper for the AutoAd API.
 * JSON bodies are encoded automatically; FormData is passed through untouched.
 */
export async function apiRequest(
  path,
  { method = 'GET', body, headers, signal, cache } = {},
) {
  const isFormData =
    typeof FormData !== 'undefined' && body instanceof FormData
  const requestHeaders = new Headers(headers)

  if (body !== undefined && !isFormData && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json')
  }

  let response
  try {
    response = await fetch(path, {
      method,
      headers: requestHeaders,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? body
            : JSON.stringify(body),
      ...(cache ? { cache } : {}),
      signal,
    })
  } catch (error) {
    if (error?.name === 'AbortError') throw error
    throw new ApiError(
      'Could not reach the server. Check that the backend is running and try again.',
    )
  }

  if (!response.ok) {
    throw new ApiError(await readErrorMessage(response), response.status)
  }
  if (response.status === 204) return null

  const contentType = response.headers.get('content-type') || ''
  if (contentType.includes('application/json')) return response.json()
  return response
}

export function getHealth({ signal } = {}) {
  return apiRequest('/api/health', { signal })
}
