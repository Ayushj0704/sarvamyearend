import { useCallback, useState } from 'react'
import AppShell from '../components/AppShell.jsx'
import Notice from '../components/Notice.jsx'
import NewAdPage from '../features/ads/pages/NewAdPage.jsx'
import SavedAdPage from '../features/ads/pages/SavedAdPage.jsx'
import LandingPage from '../features/landing/LandingPage.jsx'
import ProjectFormPage from '../features/projects/pages/ProjectFormPage.jsx'
import ProjectPage from '../features/projects/pages/ProjectPage.jsx'
import ProjectsPage from '../features/projects/pages/ProjectsPage.jsx'
import {
  findProject,
  findSavedAd,
  listProjects,
} from '../features/projects/operations.js'
import { loadStore, saveStore } from '../features/projects/storage.js'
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
  const [banner, setBanner] = useState(() => {
    if (!loadResult.message) return null
    return {
      tone: loadResult.status === 'unavailable' ? 'warning' : 'info',
      message: loadResult.message,
      dismissible: loadResult.status !== 'unavailable',
    }
  })

  const saveStoreChange = useCallback((nextStore) => {
    const result = saveStore(nextStore)
    if (!result.ok) return result
    setStore(nextStore)
    setBanner(null)
    return result
  }, [])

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
    } else if (match) {
      page = (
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
