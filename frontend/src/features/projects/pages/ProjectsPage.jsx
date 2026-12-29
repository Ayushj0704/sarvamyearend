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

function ArrowIcon({ className = 'h-4 w-4' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className={className}>
      <path
        d="M5.5 14.5 14.5 5.5m0 0h-6m6 0v6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function projectInitials(name) {
  const words = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  const letters = words.slice(0, 2).map((word) => Array.from(word)[0] || '')
  return (letters.join('') || 'A').toUpperCase()
}

function ProjectsPage({ projects }) {
  const hasProjects = projects.length > 0
  const totalAds = projects.reduce(
    (total, project) => total + (project.ads?.length || 0),
    0,
  )

  return (
    <div>
      <section className="ui-editorial-hero ui-card-accent flex flex-col gap-7 p-6 sm:p-9 lg:flex-row lg:items-end lg:justify-between lg:p-11">
        <div className="max-w-3xl">
          <p className="ui-kicker">Your projects</p>
          <h1 className="mt-4 font-editorial text-[clamp(3.2rem,7.2vw,6.2rem)] leading-[0.86] tracking-[-0.04em] text-balance text-ink">
            What are you promoting?
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-pretty text-ink-soft sm:text-lg">
            Keep each business in its own project. Set it up once, and every ad
            uses the details you saved, from ideas and copy to AI posters and
            beta videos.
          </p>
          {hasProjects ? (
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="ui-tag ui-tag-solid">
                {projects.length} {projects.length === 1 ? 'project' : 'projects'}
              </span>
              <span className="ui-tag">
                {totalAds} saved {totalAds === 1 ? 'ad' : 'ads'}
              </span>
              <span className="ui-tag">AI visuals with Treg</span>
            </div>
          ) : null}
        </div>

        {hasProjects ? (
          <AppLink
            to="/projects/new"
            className="ui-primary inline-flex min-h-12 shrink-0 items-center justify-center gap-2 self-start rounded-full px-6 py-3 text-base font-semibold lg:self-auto"
          >
            <PlusIcon />
            New project
          </AppLink>
        ) : null}
      </section>

      {hasProjects ? (
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {projects.map((project, index) => {
            const adCount = project.ads.length
            return (
              <li
                key={project.id}
                className="ui-stagger"
                style={{ '--enter-delay': `${Math.min(index, 5) * 55}ms` }}
              >
                <AppLink
                  to={`/projects/${encodeURIComponent(project.id)}`}
                  className="group ui-card ui-card-accent ui-card-hover ui-project-card flex h-full flex-col rounded-3xl border border-ink/12 bg-white p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt sm:p-7"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-3.5">
                      <span className="ui-avatar" aria-hidden="true">
                        {projectInitials(project.profile.businessName)}
                      </span>
                      <h2 className="font-editorial text-3xl leading-[0.95] tracking-[-0.025em] break-words text-ink">
                        {project.profile.businessName}
                      </h2>
                    </div>
                    <span className="ui-tag shrink-0">
                      {adCount === 0
                        ? 'No ads yet'
                        : `${adCount} ${adCount === 1 ? 'ad' : 'ads'}`}
                    </span>
                  </div>

                  <p className="mt-4 line-clamp-3 text-base leading-relaxed text-ink-soft">
                    {project.profile.products}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-ink/8 pt-4">
                    <span className="ui-tag">{getToneLabel(project.profile.tone)}</span>
                    <span className="ui-tag">
                      {getLanguageLabel(project.profile.language)}
                    </span>
                    <span className="ui-card-arrow ml-auto grid h-8 w-8 place-items-center rounded-full bg-paper-deep/70 text-ink-soft">
                      <ArrowIcon />
                    </span>
                  </div>
                </AppLink>
              </li>
            )
          })}
        </ul>
      ) : (
        <section className="ui-empty mt-10 rounded-2xl border border-dashed px-6 py-12 text-center sm:py-16">
          <div className="ui-dropzone-icon mx-auto">
            <PlusIcon className="h-5 w-5" />
          </div>
          <h2 className="mt-5 font-editorial text-4xl leading-none tracking-[-0.025em] text-ink">
            Create your first project
          </h2>
          <p className="mx-auto mt-2 max-w-md text-base leading-relaxed text-ink-soft">
            Add your business name, what you sell and how your ads should sound.
            It takes about a minute.
          </p>
          <AppLink
            to="/projects/new"
            className="ui-primary mt-7 inline-flex min-h-12 items-center justify-center rounded-full px-7 py-3 text-base font-semibold"
          >
            Create project
          </AppLink>
        </section>
      )}
    </div>
  )
}

export default ProjectsPage
