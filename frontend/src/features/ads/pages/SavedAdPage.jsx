import { useEffect, useRef, useState } from 'react'
import { AppLink } from '../../../app/router.jsx'
import Notice from '../../../components/Notice.jsx'
import Spinner from '../../../components/Spinner.jsx'
import { ApiError } from '../../../lib/api.js'
import VoiceInput from '../../voice/VoiceInput.jsx'
import VoiceoverPanel from '../../voice/VoiceoverPanel.jsx'
import { updateSavedAdContent } from '../../projects/operations.js'
import {
  AD_LIMITS,
  getLanguageLabel,
  supportsVoiceover,
} from '../../projects/model.js'
import AdMediaStudio from '../AdMediaStudio.jsx'
import CreativeKit from '../CreativeKit.jsx'
import { requestAdRevision } from '../api.js'
import {
  MEDIA_KINDS,
  deleteStoredMedia,
  getStoredMedia,
  putStoredMedia,
} from '../mediaStore.js'

const PIECES = [
  { title: 'Instagram caption', key: 'instagramCaption', rows: 4 },
  { title: 'WhatsApp message', key: 'whatsappMessage', rows: 4 },
  { title: 'Video script', key: 'videoScript', rows: 6 },
  { title: 'Voiceover script', key: 'voiceoverScript', rows: 4 },
]

const PRIMARY_BUTTON =
  'ui-primary inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 py-3 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-50'

const SECONDARY_BUTTON =
  'ui-secondary inline-flex min-h-12 items-center justify-center rounded-full border border-ink/15 bg-white px-5 py-3 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-50'

const TEXT_LINK =
  'ui-quiet-link rounded-lg text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt'

const INPUT_CLASS =
  'ui-input w-full rounded-xl border border-ink/15 bg-white px-3.5 py-3 text-base leading-relaxed text-ink shadow-sm transition-colors placeholder:text-ink-soft/60 focus:border-cobalt focus:ring-2 focus:ring-cobalt/15 focus:outline-none disabled:bg-paper-deep/60 disabled:text-ink-soft/80'

function draftFromContent(content) {
  return Object.fromEntries(
    PIECES.map(({ key }) => [
      key,
      typeof content?.[key] === 'string' ? content[key] : '',
    ]),
  )
}

function comparableText(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function formatDate(isoDate) {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function SavedAdPage({ project, ad, store, onSaveStore }) {
  const { profile } = project
  const [draft, setDraft] = useState(() => draftFromContent(ad.content))
  const [changeRequest, setChangeRequest] = useState('')
  const [changeNotice, setChangeNotice] = useState(null)
  const [editNotice, setEditNotice] = useState(null)
  const [isRevising, setIsRevising] = useState(false)
  const [isVoiceBusy, setIsVoiceBusy] = useState(false)
  const [voiceoverBlob, setVoiceoverBlob] = useState(null)
  const [voiceoverHydrated, setVoiceoverHydrated] = useState(false)
  const [initialVoiceoverBlob, setInitialVoiceoverBlob] = useState(null)
  const [posterPreviewUrl, setPosterPreviewUrl] = useState('')
  const mountedRef = useRef(true)
  const controllerRef = useRef(null)
  const initialVoiceoverKeyRef = useRef(
    `${ad?.language || ''}\u0000${typeof ad?.content?.voiceoverScript === 'string' ? ad.content.voiceoverScript : ''}`,
  )

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      controllerRef.current?.abort()
    }
  }, [])

  // Restore saved voiceover audio for this ad from this browser's IndexedDB.
  useEffect(() => {
    let cancelled = false
    async function restoreVoiceover() {
      if (!project?.id || !ad?.id) {
        if (!cancelled && mountedRef.current) setVoiceoverHydrated(true)
        return
      }
      const entry = await getStoredMedia(
        project.id,
        ad.id,
        MEDIA_KINDS.voiceover,
      )
      if (cancelled || !mountedRef.current) return
      if (entry?.blob) {
        const expectedKey = initialVoiceoverKeyRef.current
        if (!entry.meta?.scriptKey || entry.meta.scriptKey === expectedKey) {
          setInitialVoiceoverBlob(entry.blob)
          setVoiceoverBlob(entry.blob)
        } else {
          deleteStoredMedia(project.id, ad.id, MEDIA_KINDS.voiceover)
        }
      }
      setVoiceoverHydrated(true)
    }
    restoreVoiceover()
    return () => {
      cancelled = true
    }
  }, [project?.id, ad?.id])

  const savedDate = formatDate(ad.updatedAt || ad.createdAt)
  const projectPath = `/projects/${encodeURIComponent(project.id)}`
  const isDirty = PIECES.some(
    ({ key }) =>
      comparableText(draft[key]) !== comparableText(ad.content?.[key]),
  )
  const ideaTitle =
    typeof ad.idea?.title === 'string' ? ad.idea.title.trim() : ''
  const ideaReason =
    typeof ad.idea?.reason === 'string' ? ad.idea.reason.trim() : ''
  const draftVoiceoverScript = comparableText(draft.voiceoverScript)

  useEffect(() => {
    if (draftVoiceoverScript) return
    setInitialVoiceoverBlob(null)
    setVoiceoverBlob(null)
    if (project?.id && ad?.id) {
      deleteStoredMedia(project.id, ad.id, MEDIA_KINDS.voiceover)
    }
  }, [draftVoiceoverScript, project?.id, ad?.id])

  function handleAudioChange(blob) {
    setVoiceoverBlob(blob)
    if (!blob) setInitialVoiceoverBlob(null)
    if (!project?.id || !ad?.id) return
    if (blob) {
      const scriptKey = `${ad.language}\u0000${draftVoiceoverScript}`
      putStoredMedia(project.id, ad.id, MEDIA_KINDS.voiceover, blob, {
        scriptKey,
        name: 'autoad-voiceover.wav',
      })
    } else {
      deleteStoredMedia(project.id, ad.id, MEDIA_KINDS.voiceover)
    }
  }

  function operationErrorMessage(error, fallback) {
    if (error?.name === 'ProjectNotFoundError') {
      return 'This project no longer exists in this browser. Go back to your projects and try again.'
    }
    if (error?.name === 'AdNotFoundError') {
      return 'This saved ad no longer exists. Go back to the project and refresh.'
    }
    return fallback
  }

  function handleDraftChange(key, value) {
    setDraft((current) => ({ ...current, [key]: value }))
    if (editNotice) setEditNotice(null)
  }

  function handleDiscardDraft() {
    if (isRevising) return
    setDraft(draftFromContent(ad.content))
    setEditNotice(null)
  }

  function handleSaveDraft() {
    if (isRevising) return
    setEditNotice(null)

    if (!PIECES.some(({ key }) => comparableText(draft[key]))) {
      setEditNotice({
        tone: 'error',
        message: 'Add at least one piece of ad text before saving.',
      })
      return
    }
    if (!store || typeof onSaveStore !== 'function') {
      setEditNotice({
        tone: 'error',
        message: 'Could not save changes right now. Please refresh and try again.',
      })
      return
    }

    try {
      const result = updateSavedAdContent(store, project.id, ad.id, draft, {
        language: ad.language,
      })
      const saved = onSaveStore(result.store)
      if (!saved.ok) {
        setEditNotice({ tone: 'error', message: saved.message })
        return
      }
      setDraft(draftFromContent(result.ad.content))
      setEditNotice({ tone: 'info', message: 'Changes saved to history.' })
    } catch (error) {
      if (
        typeof error?.message === 'string' &&
        error.message.startsWith('An ad needs')
      ) {
        setEditNotice({ tone: 'error', message: error.message })
        return
      }
      setEditNotice({
        tone: 'error',
        message: operationErrorMessage(
          error,
          'Could not save changes right now. Please try again.',
        ),
      })
    }
  }

  function handleChangeRequestChange(event) {
    setChangeRequest(event.target.value)
    if (changeNotice) setChangeNotice(null)
  }

  function handleTranscript(text) {
    const cleaned = typeof text === 'string' ? text.trim() : ''
    if (!cleaned) return
    setChangeRequest((current) => {
      const existing = current.trimEnd()
      const joined = existing ? `${existing} ${cleaned}` : cleaned
      return joined.slice(0, AD_LIMITS.changeRequest)
    })
    if (changeNotice) setChangeNotice(null)
  }

  async function handleApplyChanges(event) {
    event.preventDefault()
    if (isRevising || isVoiceBusy) return
    if (isDirty) {
      setChangeNotice({
        tone: 'error',
        message:
          'Save or discard your text edits first, then ask for changes.',
      })
      return
    }

    const requestText = changeRequest.trim()
    if (!requestText) {
      setChangeNotice({
        tone: 'error',
        message: 'Describe the change you want first, or record it with the mic.',
      })
      return
    }

    setChangeNotice(null)
    setEditNotice(null)
    setIsRevising(true)
    const controller = new AbortController()
    controllerRef.current = controller

    try {
      const revisedContent = await requestAdRevision({
        project,
        ad,
        changeRequest: requestText,
        signal: controller.signal,
      })
      if (!mountedRef.current || controller.signal.aborted) return

      setDraft(draftFromContent(revisedContent))
      setChangeRequest('')

      if (!store || typeof onSaveStore !== 'function') {
        setChangeNotice({
          tone: 'error',
          message:
            "The ad was revised, but it couldn't be saved. Use Save changes to try again.",
        })
        return
      }

      try {
        const result = updateSavedAdContent(
          store,
          project.id,
          ad.id,
          revisedContent,
          {
            language: ad.language,
            creativeDirection:
              revisedContent.creativeDirection ?? ad.creativeDirection,
          },
        )
        const saved = onSaveStore(result.store)
        if (!saved.ok) {
          setChangeNotice({
            tone: 'error',
            message: `The ad was revised, but it couldn't be saved. ${saved.message}`,
          })
          return
        }
        setDraft(draftFromContent(result.ad.content))
        setChangeNotice({
          tone: 'info',
          message: 'Changes applied and saved to history.',
        })
      } catch (error) {
        setChangeNotice({
          tone: 'error',
          message: `The ad was revised, but it couldn't be saved. ${operationErrorMessage(
            error,
            'Use Save changes to try again.',
          )}`,
        })
      }
    } catch (caught) {
      if (!mountedRef.current || caught?.name === 'AbortError') return
      setChangeNotice({
        tone: 'error',
        message:
          caught instanceof ApiError
            ? caught.message
            : 'Could not update this ad right now. Please try again.',
      })
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null
      if (mountedRef.current) setIsRevising(false)
    }
  }

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AppLink
          to={projectPath}
          className="ui-quiet-link inline-flex items-center gap-1.5 rounded-lg text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt"
        >
          <span aria-hidden="true">&larr;</span>
          Back to project
        </AppLink>
        <span className="ui-tag">Saved ad workspace</span>
      </div>

      <header className="mt-5 grid gap-6 border-b border-ink/10 pb-7 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div className="min-w-0">
          <p className="ui-kicker">Saved ad · {profile.businessName}</p>
          <h1 className="mt-3 max-w-4xl font-editorial text-[clamp(2.8rem,5.6vw,5rem)] leading-[0.92] tracking-[-0.03em] break-words text-balance text-ink">
            {ad.occasion}
          </h1>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm font-medium text-ink-soft">
            {savedDate ? <span>Saved {savedDate}</span> : null}
            <span className="ui-tag">{getLanguageLabel(ad.language)}</span>
            {isDirty ? (
              <span className="rounded-full bg-[#f8e4af] px-2.5 py-1 text-sm font-semibold text-ink">
                Unsaved changes
              </span>
            ) : null}
          </div>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-soft">
            Ad language applies to generated ads only. Edit the words directly,
            ask for a revision, create voiceover and generate your AI poster
            and beta video from the same saved ad.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 lg:justify-end">
          <AppLink
            to={projectPath}
            className={SECONDARY_BUTTON}
          >
            Project page
          </AppLink>
          <AppLink
            to={`${projectPath}/ads/new`}
            className={PRIMARY_BUTTON}
          >
            Start another ad
          </AppLink>
        </div>
      </header>

      <nav
        aria-label="Saved ad sections"
        className="ui-jumpbar mt-5"
      >
        <a href="#edit-text">Edit text</a>
        <a href="#revise">Ask for changes</a>
        {draftVoiceoverScript ? <a href="#voiceover">Voiceover</a> : null}
        <a href="#photo-ads-heading">AI poster and video</a>
      </nav>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
        <section id="edit-text" className="scroll-mt-24">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="ui-kicker">Creative Kit · direct editing</p>
              <h2 className="mt-2 font-editorial text-3xl leading-none tracking-[-0.02em] text-ink sm:text-4xl">
                Edit ad text
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">
                Change any section directly, switch between Instagram,
                WhatsApp, video script and voiceover, then save your changes.
              </p>
            </div>
            {isDirty ? (
              <span className="self-start rounded-full bg-[#f8e4af] px-2.5 py-1 text-sm font-semibold text-ink sm:self-auto">
                Unsaved changes
              </span>
            ) : null}
          </div>

          <div className="mt-4">
            <CreativeKit
              draft={draft}
              editable
              onChange={handleDraftChange}
              disabled={isRevising}
              businessName={profile.businessName}
              languageLabel={getLanguageLabel(ad.language)}
              voiceoverSupported={supportsVoiceover(ad.language)}
              posterUrl={posterPreviewUrl}
              headline={ad?.creativeDirection?.headline || ad?.idea?.title || ''}
            />
          </div>

          {editNotice ? (
            <div className="mt-4">
              <Notice
                tone={editNotice.tone}
                onDismiss={() => setEditNotice(null)}
              >
                {editNotice.message}
              </Notice>
            </div>
          ) : null}

          <div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={handleSaveDraft}
              disabled={!isDirty || isRevising}
              className={PRIMARY_BUTTON}
            >
              Save changes
            </button>
            {isDirty ? (
              <button
                type="button"
                onClick={handleDiscardDraft}
                disabled={isRevising}
                className={SECONDARY_BUTTON}
              >
                Discard changes
              </button>
            ) : null}
          </div>
        </section>

        <aside className="grid content-start gap-4">
          <section
            id="revise"
            aria-labelledby="change-request-heading"
            className="ui-card ui-revision-panel scroll-mt-24 rounded-2xl border p-5 sm:p-6"
          >
            <p className="ui-kicker">Sarvam revision</p>
            <h2
              id="change-request-heading"
              className="mt-2 font-editorial text-3xl leading-none tracking-[-0.02em] text-ink"
            >
              Ask for changes
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Tell AutoAd what to change in this saved ad. Use your voice or
              type it. AutoAd keeps your saved facts and language.
            </p>

            <form onSubmit={handleApplyChanges} className="mt-4">
              <label
                htmlFor="change-request"
                className="block text-sm font-semibold text-ink"
              >
                What should change?
              </label>
              <textarea
                id="change-request"
                name="changeRequest"
                value={changeRequest}
                onChange={handleChangeRequestChange}
                maxLength={AD_LIMITS.changeRequest}
                rows={3}
                disabled={isRevising}
                placeholder="e.g. Make the caption shorter and keep the WhatsApp message friendly."
                className={`mt-2 resize-y ${INPUT_CLASS}`}
              />
              <p className="mt-1 text-right text-sm text-ink-soft/80">
                {changeRequest.length}/{AD_LIMITS.changeRequest}
              </p>

              <div className="ui-mic-panel">
                <VoiceInput
                  onTranscript={handleTranscript}
                  onBusyChange={setIsVoiceBusy}
                  buttonLabel="Record change"
                  hint="Up to 30 seconds. Edit the transcript above before applying."
                  disabled={isRevising}
                />
              </div>

              {changeNotice ? (
                <div className="mt-4">
                  <Notice
                    tone={changeNotice.tone}
                    onDismiss={() => setChangeNotice(null)}
                  >
                    {changeNotice.message}
                  </Notice>
                </div>
              ) : null}

              <div className="mt-4">
                <button
                  type="submit"
                  disabled={
                    isRevising ||
                    isVoiceBusy ||
                    !changeRequest.trim() ||
                    isDirty
                  }
                  className={`w-full sm:w-auto ${PRIMARY_BUTTON}`}
                >
                  {isRevising ? (
                    <>
                      <Spinner />
                      Updating your ad...
                    </>
                  ) : (
                    'Apply changes'
                  )}
                </button>
                {isDirty ? (
                  <p className="mt-2 text-sm text-ink-soft">
                    Save or discard your text edits first, then ask for
                    changes.
                  </p>
                ) : null}
              </div>
            </form>
          </section>

          {ideaTitle || ideaReason ? (
            <section className="ui-card rounded-2xl border border-ink/12 bg-paper-light p-5 shadow-sm sm:p-6">
              <p className="ui-kicker">Chosen idea</p>
              {ideaTitle ? (
                <p className="mt-2 font-editorial text-2xl leading-tight break-words text-ink">
                  {ideaTitle}
                </p>
              ) : null}
              {ideaReason ? (
                <p className="mt-2 text-sm leading-relaxed break-words text-ink-soft">
                  {ideaReason}
                </p>
              ) : null}
            </section>
          ) : null}
        </aside>
      </div>

      {draftVoiceoverScript ? (
        voiceoverHydrated ? (
          <VoiceoverPanel
            key={`${ad.id}-${ad.language}`}
            script={draftVoiceoverScript}
            language={ad.language}
            disabled={isRevising}
            initialBlob={initialVoiceoverBlob}
            onAudioChange={handleAudioChange}
          />
        ) : (
          <section
            id="voiceover"
            aria-busy="true"
            className="ui-card ui-card-accent mt-6 scroll-mt-24 rounded-2xl border border-ink/12 bg-white p-5 shadow-sm sm:p-6"
          >
            <h2 className="ui-kicker">Voiceover</h2>
            <p className="mt-2 flex items-center gap-2 text-base leading-relaxed text-ink-soft">
              <Spinner />
              Checking for a saved voiceover...
            </p>
          </section>
        )
      ) : null}

      <AdMediaStudio
        projectId={project.id}
        ad={ad}
        profile={profile}
        voiceoverBlob={voiceoverBlob}
        disabled={isRevising}
        onPosterUrlChange={setPosterPreviewUrl}
      />

      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-ink/10 pt-5">
        <AppLink to={projectPath} className={TEXT_LINK}>
          Back to project
        </AppLink>
        <AppLink to={`${projectPath}/ads/new`} className={TEXT_LINK}>
          Start another ad
        </AppLink>
      </div>
    </div>
  )
}

export default SavedAdPage
