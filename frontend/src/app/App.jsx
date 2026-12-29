import { useCallback, useEffect, useRef, useState } from 'react'
import AppShell from '../components/AppShell.jsx'
import Notice from '../components/Notice.jsx'
import NewAdPage from '../features/ads/pages/NewAdPage.jsx'
import SavedAdPage from '../features/ads/pages/SavedAdPage.jsx'
import LandingPage from '../features/landing/LandingPage.jsx'
import { normalizeStore } from '../features/projects/model.js'
import ProjectFormPage from '../features/projects/pages/ProjectFormPage.jsx'
import ProjectPage from '../features/projects/pages/ProjectPage.jsx'
import ProjectsPage from '../features/projects/pages/ProjectsPage.jsx'
import {
  findProject,
  findSavedAd,
  listProjects,
} from '../features/projects/operations.js'
import { loadStore, saveStore } from '../features/projects/storage.js'
import {
  fetchCloudWorkspace,
  saveCloudWorkspace,
} from '../features/projects/workspaceSync.js'
import NotFoundPage from '../pages/NotFoundPage.jsx'
import { RouterProvider } from './router.jsx'
import { useRouter } from './router-context.js'

function decodeRouteId(value) {
  try {
    return decodeURIComponent(value)
  } catch {
    return ''
  }
}

function AutoAdApp() {
  const { path, navigate } = useRouter()
  const [loadResult] = useState(() => loadStore())
  const [store, setStore] = useState(loadResult.store)
  const [cloudHydrating, setCloudHydrating] = useState(true)
  const [banner, setBanner] = useState(() => {
    if (!loadResult.message) return null
    return {
      tone: loadResult.status === 'unavailable' ? 'warning' : 'info',
      message: loadResult.message,
      dismissible: loadResult.status !== 'unavailable',
    }
  })
  const storeRef = useRef(store)
  const cloudTimerRef = useRef(null)
  const localChangedRef = useRef(false)
  const cloudNoticeShownRef = useRef(false)

  useEffect(() => {
    storeRef.current = store
  }, [store])

  const showCloudNotice = useCallback((message) => {
    if (!message || cloudNoticeShownRef.current) return
    cloudNoticeShownRef.current = true
    setBanner({
      tone: 'info',
      message,
      dismissible: true,
    })
  }, [])

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    const hydrate = async () => {
      try {
        const cloud = await fetchCloudWorkspace({ signal: controller.signal })
        if (cancelled) return
        const cloudStore = cloud?.store
        const cloudProjects = Array.isArray(cloudStore?.projects)
          ? cloudStore.projects
          : []
        if (cloud?.persisted && cloudProjects.length > 0) {
          if (localChangedRef.current) {
            try {
              const result = await saveCloudWorkspace(storeRef.current)
              if (result?.persisted === false) {
                showCloudNotice(
                  result.message ||
                    'Saved on this device. Private cloud sync is unavailable right now.',
                )
              } else if (result?.persisted) {
                cloudNoticeShownRef.current = false
              }
            } catch {
              // Keep local work; the next edit will try syncing again.
            }
            return
          }
          const normalized = normalizeStore(cloudStore)
          if (normalized && (!normalized.changed || normalized.migratedOnly)) {
            const current = JSON.stringify(storeRef.current)
            const remote = JSON.stringify(normalized.store)
            if (remote !== current) {
              const saved = saveStore(normalized.store)
              if (saved.ok) {
                setStore(normalized.store)
                storeRef.current = normalized.store
                setBanner({
                  tone: 'info',
                  message: 'Workspace loaded from private cloud sync.',
                  dismissible: true,
                })
              }
            }
          }
        } else if (storeRef.current?.projects?.length) {
          const result = await saveCloudWorkspace(storeRef.current)
          if (result?.persisted === false) {
            showCloudNotice(
              result.message ||
                'Workspace sync is unavailable. Local work is still saved on this device.',
            )
          } else if (result?.persisted) {
            cloudNoticeShownRef.current = false
          }
        } else if (
          cloud?.persisted === false &&
          cloud?.message &&
          /not configured|unavailable/i.test(cloud.message)
        ) {
          showCloudNotice(cloud.message)
        }
      } catch {
        // Local storage remains the reliable fallback when sync is offline.
      } finally {
        if (!cancelled) setCloudHydrating(false)
      }
    }
    hydrate()
    return () => {
      cancelled = true
      controller.abort()
      if (cloudTimerRef.current) window.clearTimeout(cloudTimerRef.current)
    }
  }, [showCloudNotice])

  const queueCloudSave = useCallback((nextStore) => {
    if (cloudTimerRef.current) window.clearTimeout(cloudTimerRef.current)
    cloudTimerRef.current = window.setTimeout(async () => {
      try {
        const result = await saveCloudWorkspace(nextStore)
        if (result && result.persisted === false) {
          showCloudNotice(
            result.message ||
              'Saved on this device. Private cloud sync is unavailable right now.',
          )
          return
        }
        if (result?.persisted) cloudNoticeShownRef.current = false
      } catch {
        setBanner({
          tone: 'warning',
          message:
            'Saved on this device. Private cloud sync is unavailable right now.',
          dismissible: true,
        })
      }
    }, 600)
  }, [showCloudNotice])

  const saveStoreChange = useCallback(
    (nextStore) => {
      const result = saveStore(nextStore)
      if (!result.ok) return result
      localChangedRef.current = true
      setStore(nextStore)
      setBanner(null)
      queueCloudSave(nextStore)
      return result
    },
    [queueCloudSave],
  )

  let page
  let variant = 'app'
  if (path === '/') {
    page = <LandingPage />
    variant = 'landing'
  } else if (path === '/projects') {
    page = <ProjectsPage projects={listProjects(store)} />
  } else if (path === '/projects/new') {
    page = (
      <ProjectFormPage
        key="new-project"
        mode="create"
        store={store}
        onSaveStore={saveStoreChange}
        onSaved={(projectId) =>
          navigate(`/projects/${encodeURIComponent(projectId)}`, {
            replace: true,
          })
        }
      />
    )
  } else {
    const newAdMatch = path.match(/^\/projects\/([^/]+)\/ads\/new$/)
    const savedAdMatch = newAdMatch
      ? null
      : path.match(/^\/projects\/([^/]+)\/ads\/([^/]+)$/)
    const editMatch = path.match(/^\/projects\/([^/]+)\/edit$/)
    const viewMatch = path.match(/^\/projects\/([^/]+)$/)
    const match = newAdMatch || savedAdMatch || editMatch || viewMatch
    const project = match
      ? findProject(store, decodeRouteId(match[1]))
      : null

    if (match && newAdMatch && project) {
      page = (
        <NewAdPage
          key={`new-ad-${project.id}`}
          project={project}
          store={store}
          onSaveStore={saveStoreChange}
          onSaved={(adId) =>
            navigate(
              `/projects/${encodeURIComponent(project.id)}/ads/${encodeURIComponent(adId)}`,
              { replace: true },
            )
          }
        />
      )
    } else if (match && savedAdMatch && project) {
      const savedAd = findSavedAd(project, decodeRouteId(savedAdMatch[2]))
      page = savedAd ? (
        <SavedAdPage
          key={`saved-ad-${project.id}-${savedAd.id}`}
          project={project}
          ad={savedAd}
          store={store}
          onSaveStore={saveStoreChange}
        />
      ) : (
        <NotFoundPage
          title="Saved ad not found"
          message="That saved ad doesn't exist in this project. It may have been deleted, or the link may be incomplete."
        />
      )
    } else if (match && editMatch && project) {
      page = (
        <ProjectFormPage
          key={`edit-${project.id}`}
          mode="edit"
          project={project}
          store={store}
          onSaveStore={saveStoreChange}
          onSaved={() =>
            navigate(`/projects/${encodeURIComponent(project.id)}`, {
              replace: true,
            })
          }
        />
      )
    } else if (match && viewMatch && project) {
      page = (
        <ProjectPage
          project={project}
          store={store}
          onSaveStore={saveStoreChange}
        />
      )
    } else if (match && cloudHydrating) {
      page = (
        <div className="mx-auto max-w-md py-24 text-center">
          <p className="font-editorial text-3xl text-ink">Loading project…</p>
          <p className="mt-2 text-sm text-ink-soft">
            Checking your synced workspace.
          </p>
        </div>
      )
    } else if (match) {
      const canvaReturned =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search || '').get('canva') === 'connected'
      page = canvaReturned ? (
        <NotFoundPage
          title="Canva is connected!"
          message={`Canva signed you in on ${window.location.origin}, where this browser doesn't have your saved project. Open AutoAd on the same address where you created the project (matching your CANVA_REDIRECT_URI), or check your cloud-synced projects below.`}
        />
      ) : (
        <NotFoundPage
          title="Project not found"
          message="That project doesn't exist in this browser. It may have been removed, or the link may be incomplete."
        />
      )
    } else {
      page = <NotFoundPage />
    }
  }

  return (
    <AppShell
      variant={variant}
      banner={
        banner ? (
          <Notice
            tone={banner.tone}
            onDismiss={banner.dismissible ? () => setBanner(null) : undefined}
          >
            {banner.message}
          </Notice>
        ) : null
      }
    >
      {page}
    </AppShell>
  )
}

function App() {
  return (
    <RouterProvider>
      <AutoAdApp />
    </RouterProvider>
  )
}

export default App
