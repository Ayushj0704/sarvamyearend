import { useEffect, useRef, useState } from 'react'
import { AppLink } from '../../../app/router.jsx'
import Notice from '../../../components/Notice.jsx'
import Spinner from '../../../components/Spinner.jsx'
import { ApiError } from '../../../lib/api.js'
import VoiceInput from '../../voice/VoiceInput.jsx'
import { addSavedAd } from '../../projects/operations.js'
import {
  AD_LIMITS,
  getLanguageLabel,
  getToneLabel,
  supportsVoiceover,
} from '../../projects/model.js'
import CreativeKit from '../CreativeKit.jsx'
import {
  requestAdContent,
  requestIdeas,
  requestVoiceover,
} from '../api.js'
import { MEDIA_KINDS, putStoredMedia } from '../mediaStore.js'

const STEPS = [
  { id: 'occasion', label: 'Occasion' },
  { id: 'ideas', label: 'Ideas' },
  { id: 'content', label: 'Ad' },
]

const PRIMARY_BUTTON =
  'ui-primary inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 py-3 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-60'

const SECONDARY_BUTTON =
  'ui-secondary inline-flex min-h-12 items-center justify-center rounded-full border border-ink/15 bg-white px-5 py-3 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-50'

function StepIndicator({ stage }) {
  const currentIndex = STEPS.findIndex((step) => step.id === stage)
  return (
    <ol aria-label="Ad steps" className="ui-stepper">
      {STEPS.map((step, index) => {
        const active = step.id === stage
        const done = index < currentIndex
        return (
          <li key={step.id} className="flex min-w-0 items-center flex-1 last:flex-none">
            <span
              aria-current={active ? 'step' : undefined}
              className={`ui-step ${active ? 'is-active' : ''} ${done ? 'is-done' : ''}`}
            >
              <span className="ui-step-node">{done ? '✓' : index + 1}</span>
              <span className="truncate">{step.label}</span>
            </span>
            {index < STEPS.length - 1 ? (
              <span
                aria-hidden="true"
                className={`ui-step-line ${done ? 'is-done' : ''}`}
              />
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}

function NewAdPage({ project, store, onSaveStore, onSaved }) {
  const { profile } = project
  const [stage, setStage] = useState('occasion')
  const [differentProject, setDifferentProject] = useState(false)

  const [occasion, setOccasion] = useState('')
  const [occasionError, setOccasionError] = useState('')
  const [isVoiceBusy, setIsVoiceBusy] = useState(false)
  const [ideas, setIdeas] = useState([])
  const [ideasError, setIdeasError] = useState('')
  const [isLoadingIdeas, setIsLoadingIdeas] = useState(false)
  const [useIdeaNotes, setUseIdeaNotes] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(null)

  const [content, setContent] = useState(null)
  const [contentError, setContentError] = useState('')
  const [isLoadingContent, setIsLoadingContent] = useState(false)
  const [voiceover, setVoiceover] = useState({
    status: 'idle',
    url: '',
    blob: null,
    error: '',
  })
  const [isSaving, setIsSaving] = useState(false)
  const [saveResult, setSaveResult] = useState({
    status: 'idle',
    adId: '',
    error: '',
  })

  const occasionInputRef = useRef(null)
  const controllersRef = useRef(new Set())
  const isMountedRef = useRef(true)
  const voiceoverUrlRef = useRef('')

  const chosenIdea =
    selectedIndex !== null && selectedIndex < ideas.length
      ? ideas[selectedIndex]
      : null
  const isVoiceoverLoading = voiceover.status === 'loading'

  useEffect(() => {
    const controllers = controllersRef.current
    isMountedRef.current = true

    return () => {
      isMountedRef.current = false
      for (const controller of controllers) controller.abort()
      controllers.clear()
      releaseVoiceoverUrl()
    }
  }, [])

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }, [stage])

  function createController() {
    const controller = new AbortController()
    controllersRef.current.add(controller)
    return controller
  }

  function releaseVoiceoverUrl() {
    if (voiceoverUrlRef.current) {
      if (typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(voiceoverUrlRef.current)
      }
      voiceoverUrlRef.current = ''
    }
  }

  function clearVoiceover() {
    releaseVoiceoverUrl()
    setVoiceover({ status: 'idle', url: '', blob: null, error: '' })
  }

  function clearSaveResult() {
    setSaveResult({ status: 'idle', adId: '', error: '' })
  }

  function handleOccasionChange(event) {
    setOccasion(event.target.value)
    if (occasionError) setOccasionError('')
    if (ideasError) setIdeasError('')
  }

  function handleTranscript(text) {
    const cleaned = typeof text === 'string' ? text.trim() : ''
    if (!cleaned) return
    setOccasion((current) => {
      const existing = current.trimEnd()
      const joined = existing ? `${existing} ${cleaned}` : cleaned
      return joined.slice(0, AD_LIMITS.occasion)
    })
    if (occasionError) setOccasionError('')
    if (ideasError) setIdeasError('')
  }

  async function handleIdeasSubmit(event) {
    event.preventDefault()
    if (isLoadingIdeas || isVoiceBusy) return

    const cleanedOccasion = occasion.trim()
    if (!cleanedOccasion) {
      setOccasionError('Describe the occasion first, or record it with the mic.')
      occasionInputRef.current?.focus()
      return
    }
    if (cleanedOccasion.length > AD_LIMITS.occasion) {
      setOccasionError(
        `Keep the occasion under ${AD_LIMITS.occasion} characters.`,
      )
      occasionInputRef.current?.focus()
      return
    }

    setOccasion(cleanedOccasion)
    setOccasionError('')
    setIdeasError('')
    setDifferentProject(false)
    clearSaveResult()
    setIsLoadingIdeas(true)
    const controller = createController()

    try {
      const result = await requestIdeas({
        project,
        occasion: cleanedOccasion,
        useIdeaNotes,
        signal: controller.signal,
      })
      if (!isMountedRef.current || controller.signal.aborted) return
      if (result.differentProject) {
        setDifferentProject(true)
        setIdeas([])
        setSelectedIndex(null)
        setContent(null)
        setContentError('')
        clearVoiceover()
        clearSaveResult()
        return
      }
      setDifferentProject(false)
      setIdeas(result.ideas)
      setSelectedIndex(null)
      setContent(null)
      setContentError('')
      clearVoiceover()
      clearSaveResult()
      setStage('ideas')
    } catch (caught) {
      if (!isMountedRef.current || caught?.name === 'AbortError') return
      setIdeasError(
        caught instanceof ApiError
          ? caught.message
          : 'Could not get ideas right now. Please try again.',
      )
    } finally {
      controllersRef.current.delete(controller)
      if (isMountedRef.current) setIsLoadingIdeas(false)
    }
  }

  function handleChangeOccasion() {
    if (isLoadingContent) return
    clearVoiceover()
    clearSaveResult()
    setContent(null)
    setContentError('')
    setIdeasError('')
    setDifferentProject(false)
    setStage('occasion')
  }

  function handleEditMismatchOccasion() {
    setDifferentProject(false)
    setIdeasError('')
    window.setTimeout(() => occasionInputRef.current?.focus(), 0)
  }

  async function handleContentSubmit(event) {
    event.preventDefault()
    if (isLoadingContent || !chosenIdea) return

    setContentError('')
    clearSaveResult()
    setIsLoadingContent(true)
    const controller = createController()

    try {
      const nextContent = await requestAdContent({
        project,
        occasion: occasion.trim(),
        idea: chosenIdea,
        signal: controller.signal,
      })
      if (!isMountedRef.current || controller.signal.aborted) return
      clearVoiceover()
      clearSaveResult()
      setContent(nextContent)
      setStage('content')
    } catch (caught) {
      if (!isMountedRef.current || caught?.name === 'AbortError') return
      setContentError(
        caught instanceof ApiError
          ? caught.message
          : 'Could not write the ad right now. Please try again.',
      )
    } finally {
      controllersRef.current.delete(controller)
      if (isMountedRef.current) setIsLoadingContent(false)
    }
  }

  async function handleCreateVoiceover() {
    if (!content || isVoiceoverLoading || isSaving) return

    releaseVoiceoverUrl()
    setVoiceover({ status: 'loading', url: '', blob: null, error: '' })
    const controller = createController()

    try {
      const blob = await requestVoiceover({
        script: content.voiceoverScript,
        language: profile.language,
        signal: controller.signal,
      })
      if (!isMountedRef.current || controller.signal.aborted) return
      if (typeof URL.createObjectURL !== 'function') {
        setVoiceover({
          status: 'error',
          url: '',
          blob: null,
          error: 'Audio playback is not supported in this browser.',
        })
        return
      }
      const url = URL.createObjectURL(blob)
      voiceoverUrlRef.current = url
      setVoiceover({ status: 'ready', url, blob, error: '' })
    } catch (caught) {
      if (!isMountedRef.current || caught?.name === 'AbortError') return
      setVoiceover({
        status: 'error',
        url: '',
        blob: null,
        error:
          caught instanceof ApiError
            ? caught.message
            : 'Could not create the voiceover right now. Please try again.',
      })
    } finally {
      controllersRef.current.delete(controller)
    }
  }

  async function handleSaveToHistory() {
    if (!content || !chosenIdea || isSaving || saveResult.status === 'saved') {
      return
    }
    if (!store || typeof onSaveStore !== 'function') {
      setSaveResult({
        status: 'idle',
        adId: '',
        error: 'Could not save this ad right now. Please refresh and try again.',
      })
      return
    }

    setIsSaving(true)
    try {
      const result = addSavedAd(store, project.id, {
        occasion: occasion.trim(),
        idea: chosenIdea,
        content,
        language: profile.language,
        creativeDirection: content.creativeDirection,
      })
      const saved = onSaveStore(result.store)
      if (!saved.ok) {
        setSaveResult({ status: 'idle', adId: '', error: saved.message })
        return
      }
      if (voiceover.status === 'ready' && voiceover.blob) {
        try {
          await putStoredMedia(
            project.id,
            result.ad.id,
            MEDIA_KINDS.voiceover,
            voiceover.blob,
            {
              scriptKey: `${profile.language}\u0000${typeof content.voiceoverScript === 'string' ? content.voiceoverScript : ''}`,
              name: 'autoad-voiceover.wav',
            },
          )
        } catch {
          // The saved ad still opens if this browser cannot store audio.
        }
      }
      if (!isMountedRef.current) return
      setSaveResult({ status: 'saved', adId: result.ad.id, error: '' })
      if (typeof onSaved === 'function') {
        onSaved(result.ad.id)
      }
    } catch (error) {
      if (!isMountedRef.current) return
      if (error?.name === 'ProjectNotFoundError') {
        setSaveResult({
          status: 'idle',
          adId: '',
          error:
            'This project no longer exists in this browser. Go back to your projects and try again.',
        })
        return
      }
      setSaveResult({
        status: 'idle',
        adId: '',
        error: 'Could not save this ad right now. Please try again.',
      })
    } finally {
      if (isMountedRef.current) setIsSaving(false)
    }
  }

  function handleBackToIdeas() {
    if (isLoadingContent || isVoiceoverLoading || isSaving) return
    clearVoiceover()
    clearSaveResult()
    setContent(null)
    setContentError('')
    setStage('ideas')
  }

  function handleStartOver() {
    if (isLoadingIdeas || isLoadingContent || isVoiceoverLoading || isSaving) {
      return
    }
    clearVoiceover()
    clearSaveResult()
    setDifferentProject(false)
    setOccasion('')
    setOccasionError('')
    setIsVoiceBusy(false)
    setIdeas([])
    setIdeasError('')
    setSelectedIndex(null)
    setContent(null)
    setContentError('')
    setStage('occasion')
  }

  let heading = "What's the occasion?"
  let intro = `Say or type what you're posting for. Tone and output language come from your project profile (${getToneLabel(profile.tone)}, ${getLanguageLabel(profile.language)}).`
  if (stage === 'occasion' && differentProject) {
    heading = 'This looks like a different project'
    intro = `This occasion seems to be about a different business or product than ${profile.businessName}.`
  } else if (stage === 'ideas') {
    heading = 'Pick an idea'
    intro = `Choose the angle that best answers your occasion. Ideas are written in ${getLanguageLabel(profile.language)} from your project profile.`
  } else if (stage === 'content') {
    heading = 'Your ad is ready'
    intro = `Written in ${getLanguageLabel(profile.language)} from your project profile.`
  }

  return (
    <div className="max-w-4xl">
      <AppLink
        to={`/projects/${encodeURIComponent(project.id)}`}
        className="ui-quiet-link inline-flex items-center gap-1.5 rounded-lg text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt"
      >
        <span aria-hidden="true">&larr;</span>
        Back to project
      </AppLink>

      <header className="mt-4">
        <p className="ui-kicker">
          New ad · {profile.businessName}
        </p>
        <h1 className="mt-3 font-editorial text-[clamp(2.8rem,5.5vw,4.8rem)] leading-[0.92] tracking-[-0.03em] text-balance text-ink">
          {heading}
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-pretty text-ink-soft sm:text-lg">
          {intro}
        </p>
        <StepIndicator stage={stage} />
      </header>

      {stage === 'occasion' ? (
        differentProject ? (
          <section
            className="ui-card ui-revision-panel mt-6 rounded-2xl border p-5 sm:p-6"
            aria-live="polite"
          >
            <p className="ui-kicker">
              Different project
            </p>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              It seems you are talking about a different project
            </h2>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-ink-soft">
              This occasion looks like it belongs to a different business or
              product than {profile.businessName}. Create a new project for it
              and answer its product questions there, so each project keeps its
              own products, prices and language.
            </p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
              <AppLink
                to="/projects/new"
                className={`w-full sm:w-auto ${PRIMARY_BUTTON}`}
              >
                Create new project
              </AppLink>
              <button
                type="button"
                onClick={handleEditMismatchOccasion}
                className={SECONDARY_BUTTON}
              >
                Edit occasion
              </button>
            </div>
          </section>
        ) : (
        <section className="ui-card ui-card-accent mt-6 rounded-2xl border border-ink/12 bg-white p-5 shadow-sm sm:p-6">
          <form noValidate onSubmit={handleIdeasSubmit} aria-busy={isLoadingIdeas}>
            <div className="flex items-baseline justify-between gap-4">
              <label
                htmlFor="ad-occasion"
                className="text-sm font-semibold text-ink"
              >
                Occasion
              </label>
              <span className="ui-tag">
                {occasion.length}/{AD_LIMITS.occasion}
              </span>
            </div>
            <textarea
              ref={occasionInputRef}
              id="ad-occasion"
              name="occasion"
              rows={2}
              value={occasion}
              onChange={handleOccasionChange}
              maxLength={AD_LIMITS.occasion}
              disabled={isLoadingIdeas}
              placeholder="e.g. New Year gifting for my candle shop"
              aria-invalid={occasionError ? 'true' : undefined}
              aria-describedby={occasionError ? 'ad-occasion-error' : undefined}
              className={`ui-input mt-2 w-full resize-y rounded-xl border bg-white px-3.5 py-3 text-base text-ink placeholder:text-ink-soft/60 shadow-sm transition-colors focus:outline-none focus:ring-2 disabled:bg-paper-light ${
                occasionError
                  ? 'border-red-400 focus:border-red-700 focus:ring-red-600/15'
                  : 'border-ink/15 focus:border-cobalt focus:ring-cobalt/15'
              }`}
            />
            {occasionError ? (
              <p
                id="ad-occasion-error"
                className="mt-1.5 text-sm font-medium text-red-700"
              >
                {occasionError}
              </p>
            ) : null}

            <div className="ui-mic-panel">
              <VoiceInput
                onTranscript={handleTranscript}
                onBusyChange={setIsVoiceBusy}
                buttonLabel="Speak occasion"
                hint="Record up to 30 seconds or upload a clip. The transcript fills the box above, and you can edit it."
                disabled={isLoadingIdeas}
              />
            </div>

            <label className="ui-template mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-ink/12 bg-paper-light/70 p-3 text-sm text-ink-soft">
              <input
                type="checkbox"
                checked={useIdeaNotes}
                onChange={(event) => setUseIdeaNotes(event.target.checked)}
                disabled={isLoadingIdeas}
                className="mt-0.5 h-4 w-4 shrink-0 accent-ink"
              />
              <span>
                Use idea notes
                <span className="mt-0.5 block text-sm leading-relaxed text-ink-soft/80">
                  Optional. Adds a few relevant prompts from AutoAd&apos;s
                  built-in idea playbook. Nothing from other projects is used.
                </span>
              </span>
            </label>

            {ideasError ? (
              <div className="mt-4">
                <Notice tone="error">{ideasError}</Notice>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={isLoadingIdeas || isVoiceBusy}
              className={`mt-5 w-full ${PRIMARY_BUTTON} sm:w-auto`}
            >
              {isLoadingIdeas ? (
                <>
                  <Spinner />
                  Getting ideas…
                </>
              ) : isVoiceBusy ? (
                'Finish voice input to continue'
              ) : (
                'Get ideas'
              )}
            </button>
          </form>
        </section>
        )
      ) : null}

      {stage === 'ideas' ? (
        <div>
          <section className="ui-card ui-card-accent mt-5 rounded-2xl border border-ink/12 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="ui-kicker">Occasion</p>
                <p className="mt-1 text-base font-medium break-words whitespace-pre-wrap text-ink">
                  {occasion}
                </p>
              </div>
              <button
                type="button"
                onClick={handleChangeOccasion}
                disabled={isLoadingContent}
                className="ui-quiet-link shrink-0 rounded-lg text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-50"
              >
                Edit
              </button>
            </div>
          </section>

          <form
            noValidate
            onSubmit={handleContentSubmit}
            className="mt-5"
            aria-busy={isLoadingContent}
          >
            <fieldset disabled={isLoadingContent}>
              <legend className="text-sm font-semibold text-ink">
                Choose one idea
              </legend>
              <div className="mt-3 grid gap-3">
                {ideas.map((idea, index) => {
                  const checked = selectedIndex === index
                  return (
                    <label
                      key={`${index}-${idea.title}`}
                      className={`ui-idea-card flex cursor-pointer items-start gap-3 rounded-2xl border p-4 ${
                        checked ? 'is-selected' : ''
                      }`}
                    >
                      <input
                        type="radio"
                        name="chosen-idea"
                        value={index}
                        checked={checked}
                        onChange={() => {
                          setSelectedIndex(index)
                          if (contentError) setContentError('')
                        }}
                        className="mt-1 h-4 w-4 shrink-0 accent-cobalt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt"
                      />
                      <span className="ui-idea-number" aria-hidden="true">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-base leading-snug font-semibold break-words text-ink">
                          {idea.title}
                        </span>
                        <span className="mt-1 block text-sm leading-relaxed break-words text-ink-soft">
                          {idea.reason}
                        </span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>

            {contentError ? (
              <div className="mt-4">
                <Notice tone="error">{contentError}</Notice>
              </div>
            ) : null}

            <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={handleChangeOccasion}
                disabled={isLoadingContent}
                className={SECONDARY_BUTTON}
              >
                Back to occasion
              </button>
              <button
                type="submit"
                disabled={!chosenIdea || isLoadingContent}
                className={PRIMARY_BUTTON}
              >
                {isLoadingContent ? (
                  <>
                    <Spinner />
                    Writing your ad…
                  </>
                ) : (
                  'Create ad with this idea'
                )}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {stage === 'content' && content ? (
        <div>
          <section className="ui-card ui-card-accent mt-5 grid gap-4 rounded-2xl border border-ink/12 bg-white p-4 shadow-sm sm:grid-cols-2 sm:p-5">
            <div className="min-w-0">
              <p className="ui-kicker">
                Occasion
              </p>
              <p className="mt-1 text-base font-medium break-words whitespace-pre-wrap text-ink">
                {occasion}
              </p>
            </div>
            <div className="min-w-0">
              <p className="ui-kicker">
                Chosen idea
              </p>
              <p className="mt-1 text-base font-medium break-words text-ink">
                {chosenIdea?.title}
              </p>
            </div>
          </section>

          <div className="mt-4">
            <CreativeKit
              content={content}
              businessName={profile.businessName}
              languageLabel={getLanguageLabel(profile.language)}
              voiceoverSupported={supportsVoiceover(profile.language)}
            />
          </div>

          {content.creativeDirection ? (
            <section className="ui-card mt-4 rounded-2xl border border-ink/12 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="ui-kicker">Sarvam creative direction</p>
                  <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">
                    {content.creativeDirection.headline}
                  </h2>
                  {content.creativeDirection.subheadline ? (
                    <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                      {content.creativeDirection.subheadline}
                    </p>
                  ) : null}
                </div>
                <span className="ui-tag capitalize">
                  {content.creativeDirection.palette} palette,{' '}
                  {content.creativeDirection.posterLayout} poster
                </span>
              </div>
              <ol className="mt-4 grid gap-2 sm:grid-cols-3">
                {content.creativeDirection.videoScenes.map((scene, index) => (
                  <li
                    key={`${index}-${scene.kicker}`}
                    className="rounded-xl border border-ink/10 bg-paper-light/60 p-3"
                  >
                    <span className="text-sm font-semibold tracking-[0.14em] text-cobalt uppercase">
                      {scene.kicker}
                    </span>
                    <p className="mt-1 text-sm leading-snug text-ink">
                      {scene.text}
                    </p>
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                Sarvam wrote this direction from your saved facts. After you
                save this ad, generate an AI poster with Treg and turn it into a
                basic beta video with optional voiceover. Canva handoff and
                media sharing live in the saved ad workspace.
              </p>
            </section>
          ) : null}

          <section className="ui-card ui-voice-studio mt-4 rounded-2xl border border-ink/12 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="ui-kicker">Voiceover studio</h2>
                <p className="mt-2 text-base leading-relaxed text-ink-soft">
                  Create the spoken version in {getLanguageLabel(profile.language)}.
                  This audio becomes the soundtrack of your basic beta video.
                </p>
              </div>
              <span className="ui-voice-studio-badge">Sarvam Bulbul</span>
            </div>

            {!supportsVoiceover(profile.language) ? (
              <div className="mt-4">
                <Notice tone="info">
                  Voiceover audio is not available for Maithili yet. You can
                  still write Maithili ad text, record voice input and create a
                  silent beta video.
                </Notice>
              </div>
            ) : voiceover.status === 'ready' && voiceover.url ? (
              <div className="mt-4 space-y-3">
                <div className="ui-voice-ready">
                  <span className="ui-voice-ready-dot" aria-hidden="true" />
                  <span>Voiceover ready - WAV audio</span>
                </div>
                <audio
                  controls
                  src={voiceover.url}
                  aria-label="Generated voiceover"
                  className="w-full"
                />
                <a
                  href={voiceover.url}
                  download="autoad-voiceover.wav"
                  className={SECONDARY_BUTTON}
                >
                  Download WAV
                </a>
              </div>
            ) : (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={handleCreateVoiceover}
                  disabled={isVoiceoverLoading || isSaving}
                  className={PRIMARY_BUTTON}
                >
                  {isVoiceoverLoading ? (
                    <>
                      <Spinner />
                      Creating voiceover...
                    </>
                  ) : voiceover.status === 'error' ? (
                    'Try voiceover again'
                  ) : (
                    'Create voiceover'
                  )}
                </button>
              </div>
            )}

            {voiceover.status === 'error' ? (
              <div className="mt-4">
                <Notice tone="error">
                  {voiceover.error ||
                    'Could not create the voiceover. Please try again.'}
                </Notice>
              </div>
            ) : null}
          </section>

          <section className="ui-card ui-card-accent mt-4 rounded-2xl border border-ink/12 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="ui-kicker">Save and continue</h2>
            <p className="mt-2 text-base leading-relaxed text-ink-soft">
              Save this ad to {profile.businessName}&apos;s history and open the
              saved ad workspace. There you can edit any text, ask for voice or
              text changes, create voiceover, generate an AI poster with Treg,
              make a basic beta video and share the real PNG or MP4.
            </p>

            {saveResult.error ? (
              <div className="mt-4">
                <Notice tone="error">{saveResult.error}</Notice>
              </div>
            ) : null}

            {saveResult.status === 'saved' ? (
              <div className="mt-4 space-y-3">
                <Notice tone="info">
                  Saved to {profile.businessName}&apos;s history.
                </Notice>
                <div className="flex flex-wrap items-center gap-3">
                  <AppLink
                    to={`/projects/${encodeURIComponent(project.id)}/ads/${encodeURIComponent(saveResult.adId)}`}
                    className={PRIMARY_BUTTON}
                  >
                    Open poster and video studio
                  </AppLink>
                  <AppLink
                    to={`/projects/${encodeURIComponent(project.id)}/ads/${encodeURIComponent(saveResult.adId)}`}
                    className={SECONDARY_BUTTON}
                  >
                    Open saved ad
                  </AppLink>
                  <AppLink
                    to={`/projects/${encodeURIComponent(project.id)}`}
                    className={SECONDARY_BUTTON}
                  >
                    Back to project
                  </AppLink>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSaveToHistory}
                disabled={isSaving}
                className={`mt-4 w-full sm:w-auto ${PRIMARY_BUTTON}`}
              >
                {isSaving ? (
                  <>
                    <Spinner />
                    Opening editor…
                  </>
                ) : (
                  'Save and open editor'
                )}
              </button>
            )}
          </section>

          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
            <button
              type="button"
              onClick={handleBackToIdeas}
              disabled={isLoadingContent || isVoiceoverLoading || isSaving}
              className="ui-quiet-link rounded-lg text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-50"
            >
              Back to ideas
            </button>
            <button
              type="button"
              onClick={handleStartOver}
              disabled={
                isLoadingIdeas ||
                isLoadingContent ||
                isVoiceoverLoading ||
                isSaving
              }
              className="ui-quiet-link rounded-lg text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt disabled:cursor-not-allowed disabled:opacity-50"
            >
              Start another ad
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default NewAdPage
