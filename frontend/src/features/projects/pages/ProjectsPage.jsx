import { AppLink } from '../../../app/router.jsx'
import { getLanguageLabel, getToneLabel } from '../model.js'

function PlusIcon({ className = 'h-4 w-4' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className={className}>
      <path
        d="M10 4.5v11M4.5 10h11"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

function ProjectsPage({ projects }) {
  const hasProjects = projects.length > 0

  return (
    <div>
      <section className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-[0.2em] text-stone-500 uppercase">
            Your projects
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-balance text-stone-900 sm:text-5xl">
            What are you promoting?
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-pretty text-stone-600 sm:text-lg">
            Keep each business in its own project. Set it up once, and every ad
            uses the details you saved.
          </p>
        </div>

        {hasProjects ? (
          <AppLink
            to="/projects/new"
            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 self-start rounded-full bg-stone-900 px-6 py-3 text-base font-semibold text-stone-50 transition-colors hover:bg-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 sm:self-auto"
          >
            <PlusIcon />
            New project
          </AppLink>
        ) : null}
      </section>

      {hasProjects ? (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {projects.map((project) => {
            const adCount = project.ads.length
            return (
              <li key={project.id}>
                <AppLink
                  to={`/projects/${encodeURIComponent(project.id)}`}
                  className="group flex h-full flex-col rounded-2xl border border-stone-200 bg-white p-5 shadow-sm transition-[border-color,box-shadow] hover:border-stone-400 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 sm:p-6"
                >
                  <div className="flex items-start justify-between gap-4">
                    <h2 className="text-xl font-semibold tracking-tight text-stone-900">
                      {project.profile.businessName}
                    </h2>
                    <span className="shrink-0 rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600">
                      {adCount === 0
                        ? 'No ads yet'
                        : `${adCount} ${adCount === 1 ? 'ad' : 'ads'}`}
                    </span>
                  </div>

                  <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-stone-600">
                    {project.profile.products}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-4">
                    <span className="rounded-full border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-700">
                      {getToneLabel(project.profile.tone)}
                    </span>
                    <span className="rounded-full border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-700">
                      {getLanguageLabel(project.profile.language)}
                    </span>
                    <span className="ml-auto text-sm font-semibold text-stone-900 group-hover:underline">
                      Open project
                    </span>
                  </div>
                </AppLink>
              </li>
            )
          })}
        </ul>
      ) : (
        <section className="mt-10 rounded-2xl border border-dashed border-stone-300 bg-white/70 px-6 py-12 text-center sm:py-16">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-stone-900 text-stone-50">
            <PlusIcon className="h-5 w-5" />
          </div>
          <h2 className="mt-5 text-xl font-semibold tracking-tight text-stone-900">
            Create your first project
          </h2>
          <p className="mx-auto mt-2 max-w-md text-base leading-relaxed text-stone-600">
            Add your business name, what you sell and how your ads should sound.
            It takes about a minute.
          </p>
          <AppLink
            to="/projects/new"
            className="mt-7 inline-flex min-h-12 items-center justify-center rounded-full bg-stone-900 px-7 py-3 text-base font-semibold text-stone-50 transition-colors hover:bg-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
          >
            Create project
          </AppLink>
        </section>
      )}
    </div>
  )
}

export default ProjectsPage
