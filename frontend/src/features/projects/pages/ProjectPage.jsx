import { AppLink } from '../../../app/router.jsx'
import { getLanguageLabel, getToneLabel } from '../model.js'

function formatDate(isoDate) {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function ProfileCard({ title, children }) {
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-xs font-semibold tracking-[0.16em] text-stone-500 uppercase">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function ProjectPage({ project }) {
  const { profile, ads } = project
  const updated = formatDate(project.updatedAt)

  return (
    <div>
      <AppLink
        to="/"
        className="inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-stone-600 transition-colors hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900"
      >
        <span aria-hidden="true">&larr;</span>
        All projects
      </AppLink>

      <header className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-[0.2em] text-stone-500 uppercase">
            Project profile
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight break-words text-stone-900 sm:text-4xl">
            {profile.businessName}
          </h1>
          {updated ? (
            <p className="mt-2 text-sm text-stone-500">Updated {updated}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-3 self-start">
          <AppLink
            to={`/projects/${encodeURIComponent(project.id)}/ads/new`}
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-stone-900 px-6 py-3 text-base font-semibold text-stone-50 transition-colors hover:bg-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
          >
            New ad
          </AppLink>
          <AppLink
            to={`/projects/${encodeURIComponent(project.id)}/edit`}
            className="inline-flex min-h-12 items-center justify-center rounded-full border border-stone-300 bg-white px-6 py-3 text-base font-semibold text-stone-800 transition-colors hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
          >
            Edit profile
          </AppLink>
        </div>
      </header>

      <div className="mt-8 grid gap-4">
        <ProfileCard title="What you sell">
          <p className="whitespace-pre-line text-base leading-relaxed text-stone-800">
            {profile.products}
          </p>
        </ProfileCard>

        <div className="grid gap-4 sm:grid-cols-2">
          <ProfileCard title="Prices">
            {profile.prices ? (
              <p className="whitespace-pre-line text-base leading-relaxed text-stone-800">
                {profile.prices}
              </p>
            ) : (
              <p className="text-base leading-relaxed text-stone-600">
                Not added. Your ads won&apos;t mention prices.
              </p>
            )}
          </ProfileCard>

          <ProfileCard title="Ad defaults">
            <dl className="space-y-3 text-base">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-stone-600">Tone</dt>
                <dd className="text-right font-medium text-stone-900">
                  {getToneLabel(profile.tone)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-stone-600">Language</dt>
                <dd className="text-right font-medium text-stone-900">
                  {getLanguageLabel(profile.language)}
                </dd>
              </div>
            </dl>
          </ProfileCard>
        </div>

        <ProfileCard title="Ads">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
            <p className="text-base leading-relaxed text-stone-600">
              {ads.length === 0
                ? 'No saved ads yet. Create a new ad to get ideas, copy and a voiceover.'
                : `${ads.length} saved ${ads.length === 1 ? 'ad' : 'ads'}.`}
            </p>
          </div>
        </ProfileCard>
      </div>
    </div>
  )
}

export default ProjectPage
