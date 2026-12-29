import { useState } from 'react'
import { AppLink } from '../../../app/router.jsx'
import Notice from '../../../components/Notice.jsx'
import {
  deleteSavedAd,
  duplicateSavedAd,
  listSavedAds,
} from '../operations.js'
import { getLanguageLabel, getToneLabel, socialInsightSourceLabel } from '../model.js'
import { deleteAdMedia } from '../../ads/mediaStore.js'
import { removeFinalPost } from '../../ads/postStore.js'

const ROW_PRIMARY_BUTTON =
  'ui-primary inline-flex min-h-11 items-center justify-center rounded-full px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-50'

const ROW_BUTTON =
  'ui-secondary inline-flex min-h-11 items-center justify-center rounded-full border border-ink/15 bg-white px-4 py-2 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-50'

const ROW_DELETE_BUTTON =
  'inline-flex min-h-11 items-center justify-center rounded-full border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-800 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-50'

const CONFIRM_DELETE_BUTTON =
  'inline-flex min-h-11 items-center justify-center rounded-full bg-red-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-50'

function formatDate(isoDate) {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function getAdPreview(ad) {
  const content = ad?.content ?? {}
  const raw = [
    content.instagramCaption,
    content.whatsappMessage,
    content.videoScript,
    content.voiceoverScript,
  ].find((value) => typeof value === 'string' && value.trim())
  if (!raw) return ''
  const compact = raw.replace(/\s+/g, ' ').trim()
  return compact.length > 220 ? `${compact.slice(0, 217).trimEnd()}…` : compact
}

function projectInitials(name) {
  const words = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  const letters = words.slice(0, 2).map((word) => Array.from(word)[0] || '')
  return (letters.join('') || 'A').toUpperCase()
}

function ProfileCard({ title, children }) {
  return (
    <section className="ui-card rounded-2xl border border-ink/12 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="ui-kicker">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  )
}

function ProjectPage({ project, store, onSaveStore }) {
  const { profile } = project
  const updated = formatDate(project.updatedAt)
  const savedAds = listSavedAds(project)
  const [notice, setNotice] = useState(null)
  const [deleteTargetId, setDeleteTargetId] = useState(null)
  const socialInsights = Array.isArray(profile.socialInsights)
    ? profile.socialInsights.filter((item) => item && (item.summary || item.handle))
    : []
  const socialLinks = Object.entries(profile.socialLinks ?? {}).filter(
    ([, value]) => typeof value === 'string' && value.trim(),
  )
  const hasContext = Boolean(
    profile.productLink ||
      profile.productInsights ||
      socialInsights.length ||
      socialLinks.length,
  )

  function operationErrorMessage(error, fallback) {
    if (error?.name === 'ProjectNotFoundError') {
      return 'This project no longer exists in this browser. Go back to your projects and try again.'
    }
    if (error?.name === 'AdNotFoundError') {
      return 'That saved ad no longer exists. Refresh the page and try again.'
    }
    return fallback
  }

  function handleDuplicate(ad) {
    setNotice(null)
    try {
      const result = duplicateSavedAd(store, project.id, ad.id)
      const saved = onSaveStore(result.store)
      if (!saved.ok) {
        setNotice({ tone: 'error', message: saved.message })
        return
      }
      setDeleteTargetId(null)
      setNotice({
        tone: 'info',
        message: 'Ad duplicated and saved to history.',
      })
    } catch (error) {
      setNotice({
        tone: 'error',
        message: operationErrorMessage(
          error,
          'Could not duplicate this ad right now. Please try again.',
        ),
      })
    }
  }

  function handleDelete(adId) {
    setNotice(null)
    try {
      const result = deleteSavedAd(store, project.id, adId)
      const saved = onSaveStore(result.store)
      if (!saved.ok) {
        setNotice({ tone: 'error', message: saved.message })
        return
      }
      setDeleteTargetId(null)
      deleteAdMedia(project.id, adId)
      removeFinalPost(project.id, adId)
      setNotice({ tone: 'info', message: 'Ad deleted from history.' })
    } catch (error) {
      setNotice({
        tone: 'error',
        message: operationErrorMessage(
          error,
          'Could not delete this ad right now. Please try again.',
        ),
      })
    }
  }

  return (
    <div>
      <AppLink
        to="/projects"
        className="ui-quiet-link inline-flex items-center gap-1.5 rounded-lg text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt"
      >
        <span aria-hidden="true">&larr;</span>
        All projects
      </AppLink>

      <header className="ui-editorial-hero ui-card-accent mt-5 p-6 sm:p-8 lg:p-10">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="ui-kicker">Project profile</p>
            <div className="mt-4 flex items-start gap-4">
              <span className="ui-avatar ui-avatar-lg" aria-hidden="true">
                {projectInitials(profile.businessName)}
              </span>
              <h1 className="min-w-0 font-editorial text-[clamp(2.8rem,6vw,5.2rem)] leading-[0.88] tracking-[-0.035em] break-words text-ink">
                {profile.businessName}
              </h1>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {updated ? (
                <span className="text-sm font-medium text-ink-soft">
                  Updated {updated}
                </span>
              ) : null}
              <span className="ui-tag ui-tag-solid">
                {savedAds.length} saved {savedAds.length === 1 ? 'ad' : 'ads'}
              </span>
              <span className="ui-tag">{getLanguageLabel(profile.language)}</span>
              <span className="ui-tag">{getToneLabel(profile.tone)}</span>
            </div>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ink-soft">
              This saved profile grounds every idea, ad and AI poster. The app
              interface stays in English; ad language applies to generated ads
              only.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <AppLink
              to={`/projects/${encodeURIComponent(project.id)}/ads/new`}
              className="ui-primary inline-flex min-h-12 items-center justify-center rounded-full px-6 py-3 text-base font-semibold"
            >
              New ad
            </AppLink>
            <AppLink
              to={`/projects/${encodeURIComponent(project.id)}/edit`}
              className="ui-secondary inline-flex min-h-12 items-center justify-center rounded-full border border-ink/15 bg-white px-6 py-3 text-base font-semibold"
            >
              Edit profile
            </AppLink>
          </div>
        </div>
      </header>

      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
        <div className="grid gap-5">
          <ProfileCard title="What you sell">
            <p className="whitespace-pre-line text-lg leading-relaxed text-ink">
              {profile.products}
            </p>
          </ProfileCard>

          <div className="grid gap-5 sm:grid-cols-2">
            <ProfileCard title="Prices">
              {profile.prices ? (
                <p className="whitespace-pre-line text-base leading-relaxed text-ink">
                  {profile.prices}
                </p>
              ) : (
                <p className="text-base leading-relaxed text-ink-soft">
                  Not added. Your ads won&apos;t mention prices.
                </p>
              )}
            </ProfileCard>

            <ProfileCard title="Ad defaults">
              <dl className="space-y-3 text-base">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-ink-soft">Tone</dt>
                  <dd className="text-right font-medium text-ink">
                    {getToneLabel(profile.tone)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-ink-soft">Language</dt>
                  <dd className="text-right font-medium text-ink">
                    {getLanguageLabel(profile.language)}
                  </dd>
                </div>
              </dl>
            </ProfileCard>
          </div>

          {hasContext ? (
            <ProfileCard title="Product and social context">
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">Product page</p>
                  {profile.productInsights ? (
                    <p className="mt-1.5 whitespace-pre-line break-words text-sm leading-relaxed text-ink-soft">
                      {profile.productInsights}
                    </p>
                  ) : null}
                  {profile.productLink ? (
                    <p className="mt-2 break-all text-sm leading-relaxed text-cobalt">
                      {profile.productLink}
                    </p>
                  ) : null}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">Public social context</p>
                  {socialInsights.length ? (
                    <ul className="mt-2 grid gap-2.5">
                      {socialInsights.map((insight, index) => (
                        <li
                          key={`${insight.platform || 'social'}-${insight.handle || index}`}
                          className="rounded-xl border border-ink/10 bg-paper-light/70 p-3 text-sm leading-relaxed text-ink-soft"
                        >
                          <span className="block font-semibold text-ink">
                            {insight.platform || 'social'}
                            {insight.handle ? ` · ${insight.handle}` : ''}
                          </span>
                          {insight.summary ? (
                            <span className="mt-1 block break-words">{insight.summary}</span>
                          ) : null}
                          {insight.source ? (
                            <span className="mt-1 block text-ink-soft/75">
                              Source: {socialInsightSourceLabel(insight)}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {socialLinks.length ? (
                    <div className="mt-3 grid gap-1.5">
                      {socialLinks.map(([key, value]) => (
                        <p
                          key={key}
                          className="text-sm leading-relaxed break-all text-cobalt"
                        >
                          <span className="font-semibold text-ink-soft">
                            {key}:{' '}
                          </span>
                          {value}
                        </p>
                      ))}
                    </div>
                  ) : null}
                  {!socialInsights.length && !socialLinks.length ? (
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                      No public social context added yet.
                    </p>
                  ) : null}
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-ink-soft/80">
                Links and public social context are optional. Product context
                can be read with Treg for AI poster prompts; ad copy and
                voiceover stay on Sarvam.
              </p>
            </ProfileCard>
          ) : null}
        </div>

        <ProfileCard title="Ad history">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
            <p className="text-base leading-relaxed text-ink-soft">
              {savedAds.length === 0
                ? 'No saved ads yet. Create a new ad and save it to history.'
                : `${savedAds.length} saved ${savedAds.length === 1 ? 'ad' : 'ads'}. Newest first.`}
            </p>
          </div>

          {notice ? (
            <div className="mt-4">
              <Notice tone={notice.tone} onDismiss={() => setNotice(null)}>
                {notice.message}
              </Notice>
            </div>
          ) : null}

          {savedAds.length > 0 ? (
            <ul className="mt-4 grid gap-3">
              {savedAds.map((ad) => {
                const adPath = `/projects/${encodeURIComponent(project.id)}/ads/${encodeURIComponent(ad.id)}`
                const date = formatDate(ad.updatedAt || ad.createdAt)
                const preview = getAdPreview(ad)
                const confirmingDelete = deleteTargetId === ad.id
                return (
                  <li
                    key={ad.id}
                    className="rounded-2xl border border-ink/12 bg-paper-light/60 p-4"
                  >
                    <div className="flex flex-col gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink-soft">
                          {date ? <span>Saved {date}</span> : null}
                          <span className="ui-tag">
                            {getLanguageLabel(ad.language)}
                          </span>
                        </div>
                        <h3 className="mt-2 font-editorial text-2xl leading-[0.98] tracking-[-0.02em] break-words text-ink">
                          <AppLink
                            to={adPath}
                            className="ui-quiet-link rounded-sm underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt"
                          >
                            {ad.occasion}
                          </AppLink>
                        </h3>
                        {ad.idea?.title ? (
                          <p className="mt-1 text-sm leading-relaxed break-words text-ink-soft">
                            {ad.idea.title}
                          </p>
                        ) : null}
                        {preview ? (
                          <p className="mt-2 line-clamp-2 text-sm leading-relaxed break-words text-ink-soft">
                            {preview}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <AppLink to={adPath} className={ROW_PRIMARY_BUTTON}>
                          Open
                        </AppLink>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(ad)}
                          className={ROW_BUTTON}
                        >
                          Duplicate
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNotice(null)
                            setDeleteTargetId(ad.id)
                          }}
                          aria-expanded={confirmingDelete}
                          className={ROW_DELETE_BUTTON}
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    {confirmingDelete ? (
                      <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
                        <p className="text-sm leading-relaxed text-red-950">
                          Delete this saved ad? This cannot be undone.
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => handleDelete(ad.id)}
                            className={CONFIRM_DELETE_BUTTON}
                          >
                            Delete permanently
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTargetId(null)}
                            className={ROW_BUTTON}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          ) : null}
        </ProfileCard>
      </div>
    </div>
  )
}

export default ProjectPage
