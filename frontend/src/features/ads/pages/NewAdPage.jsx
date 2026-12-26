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
} from '../../projects/model.js'
import {
  requestAdContent,
  requestIdeas,
  requestVoiceover,
} from '../api.js'

const STEPS = [
  { id: 'occasion', label: 'Occasion' },
  { id: 'ideas', label: 'Ideas' },
  { id: 'content', label: 'Ad' },
]

const PRIMARY_BUTTON =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-stone-900 px-6 py-3 text-base font-semibold text-stone-50 transition-colors hover:bg-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 disabled:cursor-not-allowed disabled:opacity-60'

const SECONDARY_BUTTON =
  'inline-flex min-h-12 items-center justify-center rounded-full border border-stone-300 bg-white px-5 py-3 text-sm font-semibold text-stone-800 transition-colors hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 disabled:cursor-not-allowed disabled:opacity-50'

function StepIndicator({ stage }) {
  return (
    <ol
      aria-label="Ad steps"
      className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold tracking-wide uppercase"
    >
      {STEPS.map((step, index) => {
        const active = step.id === stage
        return (
          <li key={step.id} className="flex items-center gap-2">
            {index > 0 ? (
              <span aria-hidden="true" className="text-stone-300">
                /
              </span>
            ) : null}
            <span
              aria-current={active ? 'step' : undefined}
              className={active ? 'text-stone-900' : 'text-stone-500'}
            >
              {index + 1}. {step.label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function ResultCard({ title, text }) {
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

function NewAdPage({ project, store, onSaveStore }) {
  const { profile } = project
  const [stage, setStage] = useState('occasion')
  const [differentProject, setDifferentProject] = useState(false)

  const [occasion, setOccasion] = useState('')
  const [occasionError, setOccasionError] = useState('')
  const [isVoiceBusy, setIsVoiceBusy] = useState(false)
  const [ideas, setIdeas] = useState([])
  const [ideasError, setIdeasError] = useState('')
  const [isLoadingIdeas, setIsLoadingIdeas] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState(null)

  const [content, setContent] = useState(null)
  const [contentError, setContentError] = useState('')
  const [isLoadingContent, setIsLoadingContent] = useState(false)
  const [voiceover, setVoiceover] = useState({
    status: 'idle',
    url: '',
    error: '',
  })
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
    setVoiceover({ status: 'idle', url: '', error: '' })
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
    if (!content || isVoiceoverLoading) return

    releaseVoiceoverUrl()
    setVoiceover({ status: 'loading', url: '', error: '' })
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
          error: 'Audio playback is not supported in this browser.',
        })
        return
      }
      const url = URL.createObjectURL(blob)
      voiceoverUrlRef.current = url
      setVoiceover({ status: 'ready', url, error: '' })
    } catch (caught) {
      if (!isMountedRef.current || caught?.name === 'AbortError') return
      setVoiceover({
        status: 'error',
        url: '',
        error:
          caught instanceof ApiError
            ? caught.message
            : 'Could not create the voiceover right now. Please try again.',
      })
    } finally {
      controllersRef.current.delete(controller)
    }
  }

  function handleSaveToHistory() {
    if (!content || !chosenIdea || saveResult.status === 'saved') return
    if (!store || typeof onSaveStore !== 'function') {
      setSaveResult({
        status: 'idle',
        adId: '',
        error: 'Could not save this ad right now. Please refresh and try again.',
      })
      return
    }

    try {
      const result = addSavedAd(store, project.id, {
        occasion: occasion.trim(),
        idea: chosenIdea,
        content,
        language: profile.language,
      })
      const saved = onSaveStore(result.store)
      if (!saved.ok) {
        setSaveResult({ status: 'idle', adId: '', error: saved.message })
        return
      }
      setSaveResult({ status: 'saved', adId: result.ad.id, error: '' })
    } catch (error) {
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
    }
  }

  function handleBackToIdeas() {
    if (isLoadingContent || isVoiceoverLoading) return
    clearVoiceover()
    clearSaveResult()
    setContent(null)
    setContentError('')
    setStage('ideas')
  }

  function handleStartOver() {
    if (isLoadingIdeas || isLoadingContent || isVoiceoverLoading) return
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
          New ad · {profile.businessName}
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-balance text-stone-900 sm:text-4xl">
          {heading}
        </h1>
        <p className="mt-2 max-w-xl text-base leading-relaxed text-pretty text-stone-600">
          {intro}
        </p>
        <StepIndicator stage={stage} />
      </header>

      {stage === 'occasion' ? (
        differentProject ? (
          <section
            className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6"
            aria-live="polite"
          >
            <p className="text-xs font-semibold tracking-[0.16em] text-stone-500 uppercase">
              Different project
            </p>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-stone-900 sm:text-2xl">
              It seems you are talking about a different project
            </h2>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-stone-600">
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
        <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <form noValidate onSubmit={handleIdeasSubmit} aria-busy={isLoadingIdeas}>
            <div className="flex items-baseline justify-between gap-4">
              <label
                htmlFor="ad-occasion"
                className="text-sm font-semibold text-stone-900"
              >
                Occasion
              </label>
              <span className="text-xs text-stone-500">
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
              className={`mt-2 w-full resize-y rounded-xl border bg-white px-3.5 py-3 text-base text-stone-900 placeholder:text-stone-400 shadow-sm transition-colors focus:outline-none focus:ring-2 disabled:bg-stone-50 ${
                occasionError
                  ? 'border-red-400 focus:border-red-700 focus:ring-red-600/15'
                  : 'border-stone-300 focus:border-stone-900 focus:ring-stone-900/15'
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

            <div className="mt-3">
              <VoiceInput
                onTranscript={handleTranscript}
                onBusyChange={setIsVoiceBusy}
                buttonLabel="Speak occasion"
                hint="Record up to 30 seconds or upload a clip. The transcript fills the box above, and you can edit it."
                disabled={isLoadingIdeas}
              />
            </div>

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
          <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-semibold tracking-[0.16em] text-stone-500 uppercase">
                  Occasion
                </p>
                <p className="mt-1 text-base font-medium break-words whitespace-pre-wrap text-stone-900">
                  {occasion}
                </p>
              </div>
              <button
                type="button"
                onClick={handleChangeOccasion}
                disabled={isLoadingContent}
                className="shrink-0 rounded-lg text-sm font-semibold text-stone-700 underline underline-offset-4 transition-colors hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900 disabled:cursor-not-allowed disabled:opacity-50"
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
              <legend className="text-sm font-semibold text-stone-900">
                Choose one idea
              </legend>
              <div className="mt-3 grid gap-3">
                {ideas.map((idea, index) => {
                  const checked = selectedIndex === index
                  return (
                    <label
                      key={`${index}-${idea.title}`}
                      className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-[border-color,box-shadow] ${
                        checked
                          ? 'border-stone-900 bg-white ring-1 ring-stone-900'
                          : 'border-stone-200 bg-white hover:border-stone-400'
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
                        className="mt-1 h-4 w-4 shrink-0 accent-stone-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
                      />
                      <span className="min-w-0">
                        <span className="block text-base leading-snug font-semibold break-words text-stone-900">
                          {idea.title}
                        </span>
                        <span className="mt-1 block text-sm leading-relaxed break-words text-stone-600">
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
          <section className="mt-5 grid gap-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:grid-cols-2 sm:p-5">
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-[0.16em] text-stone-500 uppercase">
                Occasion
              </p>
              <p className="mt-1 text-base font-medium break-words whitespace-pre-wrap text-stone-900">
                {occasion}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-[0.16em] text-stone-500 uppercase">
                Chosen idea
              </p>
              <p className="mt-1 text-base font-medium break-words text-stone-900">
                {chosenIdea?.title}
              </p>
            </div>
          </section>

          <div className="mt-4 grid gap-4">
            <ResultCard title="Instagram caption" text={content.instagramCaption} />
            <ResultCard title="WhatsApp message" text={content.whatsappMessage} />
            <ResultCard title="Video script" text={content.videoScript} />
            <ResultCard
              title="Voiceover script"
              text={content.voiceoverScript}
            />
          </div>

          <section className="mt-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-xs font-semibold tracking-[0.16em] text-stone-500 uppercase">
              Voiceover
            </h2>

            <p className="mt-2 text-base leading-relaxed text-stone-600">
              Create the spoken version in {getLanguageLabel(profile.language)}.
            </p>

            {voiceover.status === 'ready' && voiceover.url ? (
              <div className="mt-4 space-y-3">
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
                  disabled={isVoiceoverLoading}
                  className={PRIMARY_BUTTON}
                >
                  {isVoiceoverLoading ? (
                    <>
                      <Spinner />
                      Creating voiceover…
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

          <section className="mt-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-xs font-semibold tracking-[0.16em] text-stone-500 uppercase">
              Save this ad
            </h2>
            <p className="mt-2 text-base leading-relaxed text-stone-600">
              Save it to {profile.businessName}&apos;s history to reopen or
              duplicate it later.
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
                className={`mt-4 w-full sm:w-auto ${PRIMARY_BUTTON}`}
              >
                Save to history
              </button>
            )}
          </section>

          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
            <button
              type="button"
              onClick={handleBackToIdeas}
              disabled={isLoadingContent || isVoiceoverLoading}
              className="rounded-lg text-sm font-semibold text-stone-700 underline underline-offset-4 transition-colors hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Back to ideas
            </button>
            <button
              type="button"
              onClick={handleStartOver}
              disabled={isLoadingIdeas || isLoadingContent || isVoiceoverLoading}
              className="rounded-lg text-sm font-semibold text-stone-700 underline underline-offset-4 transition-colors hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-stone-900 disabled:cursor-not-allowed disabled:opacity-50"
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
