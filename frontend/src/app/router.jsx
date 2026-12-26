import { useCallback, useEffect, useMemo, useState } from 'react'
import { RouterContext, useRouter } from './router-context.js'

function normalizePath(path) {
  if (!path) return '/'
  const withLeadingSlash = path.startsWith('/') ? path : `/${path}`
  return withLeadingSlash.length > 1
    ? withLeadingSlash.replace(/\/+$/, '')
    : withLeadingSlash
}

export function RouterProvider({ children }) {
  const [path, setPath] = useState(() =>
    normalizePath(window.location.pathname),
  )

  useEffect(() => {
    const handlePopState = () => {
      setPath(normalizePath(window.location.pathname))
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const navigate = useCallback((to, { replace = false } = {}) => {
    const nextPath = normalizePath(to)
    if (nextPath !== normalizePath(window.location.pathname)) {
      window.history[replace ? 'replaceState' : 'pushState']({}, '', nextPath)
    }
    setPath(nextPath)
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }, [])

  const value = useMemo(() => ({ path, navigate }), [path, navigate])
  return (
    <RouterContext.Provider value={value}>{children}</RouterContext.Provider>
  )
}

export function AppLink({ to, replace = false, onClick, ...props }) {
  const { navigate } = useRouter()

  function handleClick(event) {
    onClick?.(event)
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      props.target === '_blank'
    ) {
      return
    }
    event.preventDefault()
    navigate(to, { replace })
  }

  return <a href={to} {...props} onClick={handleClick} />
}
