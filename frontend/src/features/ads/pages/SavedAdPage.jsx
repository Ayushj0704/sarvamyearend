import { AppLink } from '../../../app/router.jsx'
import { getLanguageLabel } from '../../projects/model.js'

const CONTENT_PIECES = [
  { title: 'Instagram caption', key: 'instagramCaption' },
  { title: 'WhatsApp message', key: 'whatsappMessage' },
  { title: 'Video script', key: 'videoScript' },
  { title: 'Voiceover script', key: 'voiceoverScript' },
]

function formatDate(isoDate) {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function ContentCard({ title, text }) {
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-xs font-semibold tracking-[0.16em] text-stone-500 uppercase">
        {title}
      </h2>
      <p className="mt-3 text-base leading-relaxed break-words whitespace-pre-wrap text-stone-800">
        {text}
      </p>
    </section>
  )
}

function SavedAdPage({ project, ad }) {
  const savedDate = formatDate(ad.updatedAt || ad.createdAt)
  const ideaTitle = typeof ad.idea?.title === 'string' ? ad.idea.title.trim() : ''
  const ideaReason =
    typeof ad.idea?.reason === 'string' ? ad.idea.reason.trim() : ''

  return (
    <div className="max-w-2xl">
      <AppLink
        to={`/projects/${encodeURIComponent(project.id)}`}
        className="inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-stone-600 transition-colors hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900"
      >
        <span aria-hidden="true">&larr;</span>
        Back to project
      </AppLink>

      <header className="mt-4">
        <p className="text-xs font-semibold tracking-[0.2em] text-stone-500 uppercase">
          Saved ad · {project.profile.businessName}
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight break-words text-balance text-stone-900 sm:text-4xl">
          {ad.occasion}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-medium text-stone-500">
          {savedDate ? <span>Saved {savedDate}</span> : null}
          <span className="rounded-full border border-stone-200 bg-white px-2.5 py-1">
            {getLanguageLabel(ad.language)}
          </span>
        </div>
      </header>

      {ideaTitle || ideaReason ? (
        <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
          <p className="text-xs font-semibold tracking-[0.16em] text-stone-500 uppercase">
            Chosen idea
          </p>
          {ideaTitle ? (
            <p className="mt-1 text-base font-medium break-words text-stone-900">
              {ideaTitle}
            </p>
          ) : null}
          {ideaReason ? (
            <p className="mt-1 text-sm leading-relaxed break-words text-stone-600">
              {ideaReason}
            </p>
          ) : null}
        </section>
      ) : null}

      <div className="mt-4 grid gap-4">
        {CONTENT_PIECES.map(({ title, key }) => (
          <ContentCard key={key} title={title} text={ad.content?.[key] || ''} />
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <AppLink
          to={`/projects/${encodeURIComponent(project.id)}/ads/new`}
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-stone-900 px-6 py-3 text-base font-semibold text-stone-50 transition-colors hover:bg-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
        >
          Create another ad
        </AppLink>
        <AppLink
          to={`/projects/${encodeURIComponent(project.id)}`}
          className="inline-flex min-h-12 items-center justify-center rounded-full border border-stone-300 bg-white px-5 py-3 text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
        >
          Back to project
        </AppLink>
      </div>
    </div>
  )
}

export default SavedAdPage
