import { useEffect, useRef, useState } from 'react'
import { AppLink } from '../../app/router.jsx'
import { useReducedMotion } from '../../lib/useReducedMotion.js'
import { LANGUAGES } from '../projects/model.js'
import BrandSplashPage from './BrandSplashPage.jsx'
import HeroAdShop from './HeroAdShop.jsx'
import LandingFilm from './LandingFilm.jsx'
import { Reveal } from './LandingReveal.jsx'
import { shouldShowBrandSplash } from './introStorage.js'

const TICKER_ITEMS = [
  'Homepreneurs',
  'Social sellers',
  'Solopreneurs',
  'Say it',
  'Pick an idea',
  'Words + voice',
  'Image + video',
  '12 languages',
]

const PERSONAS = [
  {
    letter: 'A',
    title: 'Homepreneurs',
    body: 'Turn what you make at home into a clear post, without a design team.',
  },
  {
    letter: 'B',
    title: 'Social sellers',
    body: 'Keep captions, voice and visuals moving when you post often.',
  },
  {
    letter: 'C',
    title: 'Solopreneurs',
    body: 'One calm place for the occasion, the ideas and the finished ad.',
  },
]

const STEPS = [
  {
    number: '01',
    label: 'The occasion',
    title: 'Start with the moment, in your own words.',
    body: 'Open a saved project, then type or speak the occasion. If a request sounds like a different business, AutoAd pauses and asks you to start a separate project instead of mixing products, prices or languages.',
    tags: ['Voice or text', '30 second clips', 'Editable transcript'],
  },
  {
    number: '02',
    label: 'The ideas',
    title: 'Choose one of three angles.',
    body: 'Every idea comes with a short reason based on your saved project details and recent ads. Pick the one that sounds like you. Idea notes are optional.',
    tags: ['3 ideas, one pick', 'Reason for each', 'Optional idea notes'],
  },
  {
    number: '03',
    label: 'The ad',
    title: 'Get the words, the voice and the visuals.',
    body: 'Generate a caption, WhatsApp message, video script and voiceover. Make the audio, add one photo for three image ad templates, then create a vertical video. Edit directly or ask for changes, save it to history, and share or download.',
    tags: ['Image + video ads', 'Voice or text changes', 'Share or download'],
  },
]

function ArrowIcon({ className = 'h-4 w-4' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className={className}>
      <path
        d="M4 10h12m0 0-4.5-4.5M16 10l-4.5 4.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function ArrowUpRightIcon({ className = 'h-4 w-4' }) {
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

function CheckIcon({ className = 'h-4 w-4' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className={className}>
      <path
        d="m4.5 10.5 3.4 3.4 7.6-8"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function MicIcon({ className = 'h-5 w-5' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
      <path
        d="M12 15.5a3.5 3.5 0 0 0 3.5-3.5V6a3.5 3.5 0 1 0-7 0v6a3.5 3.5 0 0 0 3.5 3.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

function SparkIcon({ className = 'h-4 w-4' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
      <path
        d="M12 2.5c.7 5.6 3.4 8.3 9 9-5.6.7-8.3 3.4-9 9-.7-5.6-3.4-8.3-9-9 5.6-.7 8.3-3.4 9-9Z"
        fill="currentColor"
      />
    </svg>
  )
}

function WalkthroughVisual({ activeStep }) {
  return (
    <div className="landing-walkthrough-visual">
      <div className="landing-shadow relative h-[356px] overflow-hidden rounded-[1.8rem] border border-night/20 bg-night text-paper sm:h-[390px] sm:rounded-[2.2rem] lg:h-[430px]">
        <div className="landing-grid-bg pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" />
        <div className="absolute -top-20 -right-16 h-56 w-56 rounded-full bg-cobalt/20 blur-3xl" aria-hidden="true" />
        <div className="absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-mint-soft/15 blur-3xl" aria-hidden="true" />

        <div
          className="relative z-10 flex h-11 items-center justify-between border-b border-paper/10 px-4 sm:h-12 sm:px-6"
          aria-hidden="true"
        >
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-cobalt" />
            <span className="h-2 w-2 rounded-full bg-mint" />
            <span className="h-2 w-2 rounded-full bg-mint-soft" />
          </div>
          <span className="font-mono text-[0.56rem] tracking-[0.16em] text-paper/50 uppercase sm:text-[0.62rem]">
            AutoAd / live walkthrough
          </span>
          <div className="flex items-center gap-1">
            {[0, 1, 2].map((index) => (
              <span
                key={index}
                className={`h-1 rounded-full transition-all duration-300 ${
                  activeStep === index ? 'w-4 bg-mint' : 'w-1 bg-paper/25'
                }`}
              />
            ))}
          </div>
        </div>

        <div
          className={`landing-stage ${activeStep === 0 ? 'is-active' : ''}`}
          aria-hidden="true"
        >
          <div className="flex h-full flex-col justify-center px-5 pb-4 sm:px-8 sm:pb-6">
            <p className="font-mono text-[0.6rem] tracking-[0.16em] text-mint uppercase sm:text-[0.65rem]">
              01 / The occasion
            </p>
            <h3 className="mt-2 max-w-sm font-editorial text-2xl leading-[0.95] tracking-[-0.025em] text-paper sm:mt-3 sm:text-4xl">
              What are you posting for?
            </h3>
            <div className="mt-4 rounded-2xl border border-paper/15 bg-paper/8 p-3 backdrop-blur sm:mt-5 sm:p-4">
              <div className="flex items-center justify-between gap-3 rounded-xl bg-paper px-3.5 py-3 text-ink sm:px-4">
                <span className="font-sans text-sm font-semibold sm:text-base">
                  New Year gifting for my candles
                </span>
                <span className="landing-caret h-5 w-0.5 shrink-0 rounded-full bg-cobalt" />
              </div>
              <div className="mt-3 flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-cobalt text-paper">
                  <MicIcon className="h-4.5 w-4.5" />
                </span>
                <div>
                  <p className="font-sans text-xs font-semibold text-paper sm:text-sm">
                    Tap to speak
                  </p>
                  <p className="font-mono text-[0.52rem] tracking-[0.08em] text-paper/50 uppercase sm:text-[0.58rem]">
                    or type it in your language
                  </p>
                </div>
              </div>
            </div>
            <div className="mt-4 hidden flex-wrap gap-2 sm:flex">
              {['Editable transcript', 'Different project? We stop and ask.'].map(
                (label) => (
                  <span
                    key={label}
                    className="rounded-full border border-paper/15 px-3 py-1.5 font-mono text-[0.6rem] tracking-[0.04em] text-paper/65"
                  >
                    {label}
                  </span>
                ),
              )}
            </div>
          </div>
        </div>

        <div
          className={`landing-stage ${activeStep === 1 ? 'is-active' : ''}`}
          aria-hidden="true"
        >
          <div className="flex h-full flex-col justify-center px-5 pb-4 sm:px-8 sm:pb-6">
            <p className="font-mono text-[0.6rem] tracking-[0.16em] text-mint uppercase sm:text-[0.65rem]">
              02 / Three ideas
            </p>
            <h3 className="mt-2 font-editorial text-2xl leading-[0.95] tracking-[-0.025em] text-paper sm:mt-3 sm:text-4xl">
              Three angles. Pick one.
            </h3>
            <div className="mt-4 space-y-2 sm:mt-5">
              {[
                ['Gift the glow', 'A warm New Year gifting angle for candles.'],
                ['A brighter table', 'Show the candles styled in a festive home.'],
                ['Slow unboxing', 'A simple video-script idea for a gift set.'],
              ].map(([title, reason], index) => (
                <div
                  key={title}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 sm:px-4 sm:py-3 ${
                    index === 0
                      ? 'border-mint bg-paper text-ink'
                      : 'border-paper/12 bg-paper/5 text-paper/70'
                  }`}
                >
                  <span
                    className={`grid h-6 w-6 shrink-0 place-items-center rounded-full font-mono text-[0.62rem] font-medium ${
                      index === 0
                        ? 'bg-cobalt text-paper'
                        : 'border border-paper/20 text-paper/60'
                    }`}
                  >
                    {index === 0 ? <CheckIcon className="h-3.5 w-3.5" /> : index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="font-sans text-xs font-bold sm:text-sm">{title}</p>
                    <p
                      className={`truncate font-sans text-[0.66rem] sm:text-xs ${
                        index === 0 ? 'text-ink/65' : 'text-paper/45'
                      }`}
                    >
                      {reason}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div
          className={`landing-stage ${activeStep === 2 ? 'is-active' : ''}`}
          aria-hidden="true"
        >
          <div className="flex h-full flex-col justify-center px-5 pb-4 sm:px-8 sm:pb-6">
            <p className="font-mono text-[0.6rem] tracking-[0.16em] text-mint uppercase sm:text-[0.65rem]">
              03 / The whole post
            </p>
            <h3 className="mt-2 font-editorial text-2xl leading-[0.95] tracking-[-0.025em] text-paper sm:mt-3 sm:text-4xl">
              Words, voice, visuals.
            </h3>
            <div className="mt-4 grid grid-cols-[86px_1fr] gap-2.5 sm:mt-5 sm:grid-cols-[128px_1fr] sm:gap-3">
              <div className="relative overflow-hidden rounded-xl bg-cobalt-deep p-2.5 text-paper sm:rounded-2xl sm:p-3.5">
                <div className="absolute -top-6 -right-6 h-20 w-20 rounded-full bg-mint" />
                <p className="relative font-mono text-[0.48rem] tracking-[0.12em] text-mint uppercase sm:text-[0.54rem]">
                  Image + video
                </p>
                <p className="relative mt-7 font-editorial text-lg leading-[0.86] text-paper sm:mt-10 sm:text-2xl">
                  Light up
                  <br />
                  the new
                  <br />
                  year.
                </p>
                <div className="relative mt-3 h-1 w-7 rounded-full bg-cobalt" />
              </div>
              <div className="flex flex-col justify-between gap-1.5">
                {[
                  ['Caption', 'A brighter start to the new year.'],
                  ['WhatsApp', 'Planning a New Year gift?'],
                  ['Voiceover', '0:12 / play audio'],
                  ['Video', '9:16 / fast motion'],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-lg border border-paper/10 bg-paper/5 px-2.5 py-1.5 sm:rounded-xl sm:px-3 sm:py-2"
                  >
                    <p className="font-mono text-[0.5rem] tracking-[0.1em] text-mint uppercase sm:text-[0.54rem]">
                      {label}
                    </p>
                    <p className="truncate font-sans text-[0.64rem] text-paper/80 sm:text-xs">
                      {value}
                    </p>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {['PNG', 'MP4', 'WAV', 'Share'].map((label, index) => (
                <span
                  key={label}
                  className={`rounded-full px-3 py-1.5 font-mono text-[0.58rem] tracking-[0.08em] uppercase ${
                    index === 0
                      ? 'bg-mint text-ink'
                      : 'border border-paper/15 text-paper/65'
                  }`}
                >
                  {label}
                </span>
              ))}
              <span className="hidden font-mono text-[0.56rem] tracking-[0.06em] text-paper/45 uppercase sm:inline">
                Saved in history
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function LandingPage() {
  const heroRef = useRef(null)
  const stepRefs = useRef([])
  const [activeStep, setActiveStep] = useState(0)
  const activeStepRef = useRef(0)
  const [splashEnabled] = useState(shouldShowBrandSplash)
  const [splashVisible, setSplashVisible] = useState(splashEnabled)
  const [heroReady, setHeroReady] = useState(() => !splashEnabled)
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    if (reducedMotion) {
      const hero = heroRef.current
      if (hero) {
        hero.style.setProperty('--parallax-y', '0px')
        hero.style.setProperty('--parallax-y-reverse', '0px')
        hero.style.setProperty('--parallax-y-slow', '0px')
      }
      return undefined
    }
    let frame = 0
    const update = () => {
      frame = 0
      const hero = heroRef.current
      if (!hero) return
      const y = Math.min(window.scrollY || 0, 1200)
      hero.style.setProperty('--parallax-y', `${Math.round(y * 0.16)}px`)
      hero.style.setProperty('--parallax-y-reverse', `${Math.round(y * -0.07)}px`)
      hero.style.setProperty('--parallax-y-slow', `${Math.round(y * 0.045)}px`)
    }
    const handleScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', handleScroll)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [reducedMotion])

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const anchor = window.innerHeight * 0.52
      let next = 0
      stepRefs.current.forEach((step, index) => {
        if (step && step.getBoundingClientRect().top <= anchor) next = index
      })
      if (next !== activeStepRef.current) {
        activeStepRef.current = next
        setActiveStep(next)
      }
    }
    const handleScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', handleScroll, { passive: true })
    window.addEventListener('resize', handleScroll)
    return () => {
      window.removeEventListener('scroll', handleScroll)
      window.removeEventListener('resize', handleScroll)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [])

  const ticker = [...TICKER_ITEMS, ...TICKER_ITEMS]
  const heroLines = [
    { text: 'Say the', italic: false },
    { text: 'occasion.', italic: true },
    { text: 'Get the ad.', italic: false },
  ]

  return (
    <div className="landing-page overflow-x-clip bg-paper text-ink">
      {splashVisible ? (
        <BrandSplashPage
          onReveal={() => setHeroReady(true)}
          onFinish={() => setSplashVisible(false)}
        />
      ) : null}

      <section
        ref={heroRef}
        onPointerMove={(event) => {
          if (reducedMotion) return
          const rect = event.currentTarget.getBoundingClientRect()
          event.currentTarget.style.setProperty(
            '--pointer-x',
            `${Math.round(event.clientX - rect.left)}px`,
          )
          event.currentTarget.style.setProperty(
            '--pointer-y',
            `${Math.round(event.clientY - rect.top)}px`,
          )
        }}
        className={`landing-hero relative overflow-hidden px-5 pt-10 pb-14 text-paper sm:px-8 sm:pt-14 sm:pb-20 lg:px-12 ${
          heroReady ? 'is-ready' : ''
        }`}
      >
        <div className="landing-grid-bg pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="landing-hero-glow" aria-hidden="true" />
        <div
          className="pointer-events-none absolute top-[-18%] right-[-6%] h-[480px] w-[480px] rounded-full bg-mint-soft/10 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute bottom-[-22%] left-[-10%] h-[420px] w-[420px] rounded-full bg-cobalt/35 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative mx-auto w-full max-w-[1400px]">
          <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[0.62rem] tracking-[0.14em] text-paper/60 uppercase sm:text-[0.68rem]">
            <span className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-mint" />
              Ad making for homepreneurs, social sellers and solopreneurs
            </span>
            <span className="hidden sm:inline">12 ad languages / saved in this browser</span>
          </div>

          <div className="mt-9 grid items-center gap-10 sm:mt-12 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12">
            <div className="relative z-10">
              <h1 className="font-editorial text-[clamp(4rem,11.4vw,10.8rem)] leading-[0.84] tracking-[-0.045em] text-paper">
                {heroLines.map((line, index) => (
                  <span key={line.text} className="landing-hero-line block">
                    <span
                      className={`block ${line.italic ? 'text-mint italic' : ''}`}
                      style={{ '--line-delay': `${120 + index * 110}ms` }}
                    >
                      {line.text}
                    </span>
                  </span>
                ))}
              </h1>

              <p className="mt-7 max-w-xl text-base leading-relaxed text-paper/70 sm:mt-8 sm:text-lg">
                Type or say what you are posting for. Pick one of three ideas.
                Get a caption, WhatsApp message, voiceover, image ad and short
                video, in 12 ad languages and without a blank page.
              </p>

              <div className="mt-7 flex flex-col gap-3 sm:mt-9 sm:flex-row sm:items-center">
                <AppLink
                  to="/projects/new"
                  className="group inline-flex min-h-13 items-center justify-center gap-3 rounded-full bg-paper px-6 py-3.5 text-base font-semibold text-ink transition-all hover:-translate-y-0.5 hover:bg-mint focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper"
                >
                  Create a project
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-ink text-paper transition-transform group-hover:rotate-45">
                    <ArrowUpRightIcon className="h-4 w-4" />
                  </span>
                </AppLink>
                <AppLink
                  to="/projects"
                  className="inline-flex min-h-13 items-center justify-center gap-2 rounded-full border border-paper/25 px-6 py-3.5 text-base font-semibold text-paper transition-colors hover:border-paper hover:bg-paper/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper"
                >
                  Open my projects
                </AppLink>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-2">
                <a
                  href="#film"
                  className="group inline-flex min-h-10 items-center gap-2.5 rounded-full border border-mint/35 px-4 py-2 font-mono text-[0.62rem] tracking-[0.1em] text-mint uppercase transition-colors hover:border-mint hover:bg-mint/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-mint"
                >
                  <span className="h-0 w-0 border-y-[5px] border-l-[8px] border-y-transparent border-l-mint" />
                  Watch the film
                </a>
                <ul className="flex flex-wrap gap-x-4 gap-y-2 font-mono text-[0.62rem] tracking-[0.1em] text-paper/55 uppercase sm:text-[0.66rem]">
                  {['No login', 'Saved in this browser', '12 ad languages'].map(
                    (item) => (
                      <li key={item} className="flex items-center gap-2">
                        <SparkIcon className="h-3 w-3 text-mint" />
                        {item}
                      </li>
                    ),
                  )}
                </ul>
              </div>
            </div>

            <HeroAdShop />
          </div>

          <div className="relative mt-10 flex items-center justify-between gap-4 border-t border-paper/15 pt-5 font-mono text-[0.62rem] tracking-[0.16em] text-paper/45 uppercase sm:mt-14 sm:text-[0.68rem]">
            <span>Scroll to see the flow</span>
            <span aria-hidden="true" className="landing-scroll-line h-px flex-1 bg-paper/20" />
            <span>3 steps</span>
          </div>
        </div>
      </section>

      <div
        className="landing-ticker overflow-hidden border-y border-ink/15 bg-mint py-3.5 text-ink sm:py-4"
        aria-hidden="true"
      >
        <div className="landing-ticker-track flex w-max items-center gap-6 sm:gap-8">
          {ticker.map((item, index) => (
            <span
              key={`${item}-${index}`}
              className="flex items-center gap-6 font-condensed text-xl tracking-[0.02em] uppercase sm:gap-8 sm:text-2xl lg:text-3xl"
            >
              {item}
              <SparkIcon className="h-4 w-4 text-cobalt sm:h-5 sm:w-5" />
            </span>
          ))}
        </div>
      </div>

      <section
        id="sarvam"
        aria-labelledby="sarvam-heading"
        className="relative overflow-hidden border-b border-paper/10 bg-night px-5 py-16 text-paper sm:px-8 sm:py-20 lg:px-12 lg:py-24"
      >
        <div
          className="pointer-events-none absolute -top-24 right-[-6%] h-80 w-80 rounded-full bg-mint/10 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative mx-auto w-full max-w-[1400px]">
          <Reveal className="grid gap-6 lg:grid-cols-[1fr_0.95fr] lg:items-end lg:gap-14">
            <div>
              <p className="flex items-center gap-3 font-mono text-[0.66rem] tracking-[0.18em] text-mint uppercase sm:text-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-mint" />
                Sarvam AI inside
              </p>
              <h2
                id="sarvam-heading"
                className="mt-4 font-editorial text-[clamp(2.8rem,6vw,5.8rem)] leading-[0.92] tracking-[-0.035em] text-paper"
              >
                Three Sarvam models.
                <br />
                <span className="text-mint italic">One complete ad.</span>
              </h2>
            </div>
            <p className="max-w-xl text-base leading-relaxed text-paper/70 lg:pb-2 lg:text-lg">
              AutoAd is built around Sarvam AI for understanding speech,
              writing your ad and giving it a voice. Every generation uses
              one Sarvam request, grounded in your saved business facts and
              the product link details you confirm.
            </p>
          </Reveal>

          <div className="mt-10 grid gap-4 sm:mt-12 md:grid-cols-3">
            {[
              {
                model: 'Saaras v4',
                role: 'Listens',
                body: 'Turns your recorded occasion or requested change into editable text, including Maithili voice input.',
              },
              {
                model: 'sarvam-105b',
                role: 'Writes and directs',
                body: 'Creates the three ideas, Instagram caption, WhatsApp message, video script, voiceover script, revisions and grounded poster and video direction.',
              },
              {
                model: 'Bulbul v4 Flash',
                role: 'Speaks',
                body: 'Generates natural voiceover audio in 11 Indian languages. That voiceover becomes the soundtrack of your motion video.',
              },
            ].map((item, index) => (
              <Reveal key={item.model} delay={index * 90}>
                <article className="flex h-full flex-col rounded-3xl border border-paper/12 bg-paper/[0.05] p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <span className="rounded-full bg-mint px-3 py-1 font-mono text-xs font-semibold text-night">
                      {item.model}
                    </span>
                    <span className="font-mono text-xs tracking-[0.14em] text-paper/55 uppercase">
                      0{index + 1}
                    </span>
                  </div>
                  <h3 className="mt-5 font-sans text-xl font-semibold text-paper">
                    {item.role}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-paper/70 sm:text-base">
                    {item.body}
                  </p>
                </article>
              </Reveal>
            ))}
          </div>

          <p className="mt-6 rounded-2xl border border-mint/20 bg-mint/[0.06] p-4 text-sm leading-relaxed text-paper/70 sm:text-base">
            Sarvam writes the words and creative direction. AutoAd then
            renders the photo poster in your browser and the fast multi-scene
            MP4 on the server with FFmpeg, using the selected voiceover as
            audio. Optional product pages add only confirmed public details,
            and social links stay as context you provide.
          </p>
        </div>
      </section>

      <section
        id="who-its-for"
        className="landing-audience landing-section relative overflow-hidden bg-paper-deep px-5 py-16 text-ink sm:px-8 sm:py-20 lg:px-12 lg:py-24"
      >
        <div
          className="pointer-events-none absolute -top-24 right-[-8%] h-72 w-72 rounded-full bg-mint/25 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative mx-auto w-full max-w-[1400px]">
          <Reveal className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <p className="flex items-center gap-3 font-mono text-[0.66rem] tracking-[0.18em] text-cobalt uppercase sm:text-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-cobalt" />
                Built for the way you sell
              </p>
              <h2 className="mt-4 font-editorial text-[clamp(2.7rem,5.2vw,5.4rem)] leading-[0.92] tracking-[-0.04em] text-ink">
                Made for the business
                <br />
                <span className="text-cobalt italic">you run every day.</span>
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-ink-soft sm:text-base lg:pb-2">
              No team, no studio, no complicated setup. Just your occasion and
              the language your customers read.
            </p>
          </Reveal>

          <div className="mt-10 grid gap-3 sm:mt-12 sm:grid-cols-3 sm:gap-4">
            {PERSONAS.map((persona, index) => (
              <Reveal key={persona.title} delay={index * 90}>
                <article className="landing-persona group relative flex h-full flex-col justify-between overflow-hidden rounded-[1.4rem] border border-ink/12 bg-paper p-5 sm:rounded-[1.8rem] sm:p-7">
                  <span
                    className="landing-persona-fill pointer-events-none absolute inset-0 bg-cobalt"
                    aria-hidden="true"
                  />
                  <div className="relative flex items-center justify-between gap-3">
                    <span className="font-mono text-[0.64rem] tracking-[0.16em] text-cobalt uppercase transition-colors duration-300 group-hover:text-mint">
                      {persona.letter}
                    </span>
                    <SparkIcon className="h-4 w-4 text-cobalt/50 transition-all duration-300 group-hover:rotate-90 group-hover:text-mint" />
                  </div>
                  <h3 className="relative mt-8 font-editorial text-3xl leading-[0.95] tracking-[-0.03em] text-ink transition-colors duration-300 group-hover:text-paper sm:text-4xl">
                    {persona.title}
                  </h3>
                  <p className="relative mt-3 text-sm leading-relaxed text-ink-soft transition-colors duration-300 group-hover:text-paper/75">
                    {persona.body}
                  </p>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <LandingFilm />

      <section
        id="how-it-works"
        className="landing-section relative bg-paper px-5 py-20 sm:px-8 sm:py-28 lg:px-12 lg:py-36"
      >
        <div className="mx-auto w-full max-w-[1400px]">
          <Reveal className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-16">
            <div className="max-w-4xl">
              <p className="flex items-center gap-3 font-mono text-[0.66rem] tracking-[0.18em] text-cobalt uppercase sm:text-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-cobalt" />
                01 · The flow
              </p>
              <h2 className="mt-4 font-editorial text-[clamp(3rem,6.6vw,6.6rem)] leading-[0.9] tracking-[-0.04em] text-ink">
                From a quick thought
                <br />
                <span className="text-cobalt italic">
                  to something you can post.
                </span>
              </h2>
            </div>
            <p className="max-w-sm text-base leading-relaxed text-ink-soft lg:pb-2 lg:text-right">
              No prompt engineering, no blank page. Scroll through the three
              steps while the screen stays with you.
            </p>
          </Reveal>

          <div
            className="landing-walkthrough mt-12 grid gap-7 sm:mt-16 lg:mt-20 lg:grid-cols-[1.05fr_0.95fr] lg:items-start lg:gap-16"
          >
            <WalkthroughVisual activeStep={activeStep} />

            <ol className="landing-steps grid gap-4 sm:gap-5">
              {STEPS.map((step, index) => {
                const active = index === activeStep
                return (
                  <li
                    key={step.number}
                    ref={(node) => {
                      stepRefs.current[index] = node
                    }}
                    aria-current={active ? 'step' : undefined}
                    className={`landing-step flex items-center ${
                      active ? 'is-active' : ''
                    }`}
                  >
                    <div
                      className={`w-full border-t border-ink/15 pt-6 pb-6 transition-[opacity,transform] duration-500 sm:pt-8 sm:pb-8 ${
                        active
                          ? 'translate-x-0 opacity-100'
                          : 'translate-x-0 opacity-40'
                      }`}
                    >
                      <div className="flex items-center gap-4">
                        <span
                          className={`font-mono text-xs tracking-[0.14em] uppercase ${
                            active ? 'text-cobalt' : 'text-ink-soft'
                          }`}
                        >
                          {step.number}
                        </span>
                        <span
                          aria-hidden="true"
                          className={`h-px flex-1 transition-colors duration-500 ${
                            active ? 'bg-cobalt/60' : 'bg-ink/15'
                          }`}
                        />
                        <span className="font-mono text-[0.62rem] tracking-[0.14em] text-ink-soft uppercase">
                          {step.label}
                        </span>
                      </div>
                      <h3 className="mt-5 max-w-xl font-editorial text-[clamp(2rem,3.7vw,3.5rem)] leading-[0.96] tracking-[-0.03em] text-ink">
                        {step.title}
                      </h3>
                      <p className="mt-4 max-w-lg text-sm leading-relaxed text-ink-soft sm:text-base">
                        {step.body}
                      </p>
                      <div className="mt-5 flex flex-wrap gap-2">
                        {step.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-ink/15 bg-white/45 px-3 py-1.5 font-mono text-[0.6rem] tracking-[0.04em] text-ink-soft uppercase"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ol>
          </div>
        </div>
      </section>

      <section
        id="features"
        className="landing-section relative overflow-hidden bg-night px-5 py-20 text-paper sm:px-8 sm:py-28 lg:px-12 lg:py-36"
      >
        <div className="landing-grid-bg pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
        <div className="relative mx-auto w-full max-w-[1400px]">
          <Reveal className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-16">
            <div className="max-w-4xl">
              <p className="flex items-center gap-3 font-mono text-[0.66rem] tracking-[0.18em] text-mint uppercase sm:text-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-mint" />
                02 · What you get
              </p>
              <h2 className="mt-4 font-editorial text-[clamp(3rem,6.6vw,6.6rem)] leading-[0.9] tracking-[-0.04em] text-paper">
                One idea. The words,
                <br />
                the <span className="text-mint-soft italic">voice</span>, the visuals.
              </h2>
            </div>
            <p className="max-w-sm text-base leading-relaxed text-paper/60 lg:pb-2 lg:text-right">
              AutoAd keeps the work practical: quick to start on a phone, easy
              to edit, and honest about what it knows about your business.
            </p>
          </Reveal>

          <div className="mt-12 grid gap-4 sm:mt-16 sm:grid-cols-2 lg:grid-cols-6 lg:gap-5">
            <Reveal className="sm:col-span-2 lg:col-span-4" delay={40}>
              <article className="landing-card flex h-full flex-col justify-between rounded-[1.8rem] bg-paper p-6 text-ink sm:p-8">
                <div>
                  <p className="flex items-center gap-2.5 font-mono text-[0.62rem] tracking-[0.16em] text-cobalt uppercase">
                    <span className="h-1.5 w-1.5 rounded-full bg-cobalt" />
                    Talk, don&apos;t type
                  </p>
                  <h3 className="mt-3 max-w-2xl font-editorial text-4xl leading-[0.92] tracking-[-0.03em] sm:text-5xl">
                    Speak the occasion. Edit the transcript if you want.
                  </h3>
                  <p className="mt-5 max-w-xl text-sm leading-relaxed text-ink-soft sm:text-base">
                    Record up to 30 seconds from your phone, or upload an audio
                    file. The mic stays easy to reach, and the transcript is
                    always editable before you continue.
                  </p>
                </div>
                <div className="mt-10 flex items-center gap-4 rounded-2xl border border-ink/10 bg-white/70 p-4 sm:gap-5 sm:p-5">
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-cobalt text-paper sm:h-16 sm:w-16">
                    <MicIcon className="h-6 w-6 sm:h-7 sm:w-7" />
                  </span>
                  <div className="flex h-12 flex-1 items-end gap-1.5 sm:h-14" aria-hidden="true">
                    {[28, 58, 40, 82, 48, 70, 34, 62, 44, 76, 36, 54, 68, 42, 74, 50].map(
                      (height, index) => (
                        <span
                          key={index}
                          className="landing-live-bar flex-1 rounded-full bg-ink/80"
                          style={{
                            height: `${height}px`,
                            animationDelay: `${index * 0.09}s`,
                          }}
                        />
                      ),
                    )}
                  </div>
                  <span className="hidden font-mono text-[0.6rem] tracking-[0.1em] text-ink-soft uppercase sm:block">
                    00:12
                  </span>
                </div>
              </article>
            </Reveal>

            <Reveal className="sm:col-span-2 lg:col-span-2" delay={100}>
              <article className="landing-card flex h-full flex-col rounded-[1.8rem] bg-mint p-6 text-ink sm:p-7">
                <p className="flex items-center gap-2.5 font-mono text-[0.62rem] tracking-[0.16em] text-ink/65 uppercase">
                  <span className="h-1.5 w-1.5 rounded-full bg-ink/55" />
                  Three ideas, one pick
                </p>
                <h3 className="mt-3 font-editorial text-3xl leading-[0.94] tracking-[-0.025em] sm:text-4xl">
                  Never start from a blank caption box.
                </h3>
                <p className="mt-4 text-sm leading-relaxed text-ink/70">
                  Get three campaign angles with a short reason for each,
                  grounded in the products and prices you saved.
                </p>
                <div className="mt-7 space-y-2.5">
                  {[
                    ['Gift the glow', 'Pick this'],
                    ['A festive table', 'Reason included'],
                    ['Quick unboxing', 'For a short video'],
                  ].map(([title, meta], index) => (
                    <div
                      key={title}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 ${
                        index === 0
                          ? 'border-ink bg-white'
                          : 'border-ink/15 bg-white/45'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 text-sm font-bold">
                        <span
                          className={`grid h-5 w-5 place-items-center rounded-full font-mono text-[0.58rem] ${
                            index === 0
                              ? 'bg-cobalt text-paper'
                              : 'border border-ink/25 text-ink/65'
                          }`}
                        >
                          {index === 0 ? <CheckIcon className="h-3 w-3" /> : index + 1}
                        </span>
                        {title}
                      </span>
                      <span className="font-mono text-[0.56rem] tracking-[0.04em] text-ink/55 uppercase">
                        {meta}
                      </span>
                    </div>
                  ))}
                </div>
              </article>
            </Reveal>

            <Reveal className="sm:col-span-1 lg:col-span-2" delay={40}>
              <article className="landing-card flex h-full flex-col rounded-[1.8rem] bg-cobalt-deep p-6 text-paper sm:p-7">
                <p className="flex items-center gap-2.5 font-mono text-[0.62rem] tracking-[0.16em] text-mint uppercase">
                  <span className="h-1.5 w-1.5 rounded-full bg-mint" />
                  One photo, two ads
                </p>
                <h3 className="mt-3 font-editorial text-3xl leading-[0.94] tracking-[-0.025em] sm:text-4xl">
                  Image templates and a vertical video.
                </h3>
                <p className="mt-4 text-sm leading-relaxed text-paper/65">
                  Add one product photo to draw a square image ad in one of
                  three templates, or create a fast-paced 9:16 MP4 with
                  alternating zoom, multiple text beats and your selected
                  voiceover.
                </p>
                <div className="mt-7 grid grid-cols-[1.2fr_0.8fr] gap-3">
                  <div className="relative aspect-square overflow-hidden rounded-2xl bg-paper p-3 text-ink">
                    <div className="absolute -top-6 -right-6 h-20 w-20 rounded-full bg-mint" />
                    <p className="relative font-mono text-[0.54rem] tracking-[0.1em] text-cobalt uppercase">
                      Image ad / PNG
                    </p>
                    <p className="relative mt-6 font-editorial text-2xl leading-[0.86]">
                      Light up
                      <br />
                      the new
                      <br />
                      year.
                    </p>
                    <div className="absolute bottom-3 left-3 h-1 w-8 rounded-full bg-cobalt" />
                  </div>
                  <div className="relative flex items-end overflow-hidden rounded-2xl border border-paper/15 bg-night p-3">
                    <span className="absolute top-3 right-3 h-4 w-4 rounded-full bg-mint" />
                    <div className="w-full rounded-xl bg-paper/10 p-2 text-center">
                      <span className="mx-auto block h-0 w-0 border-y-[7px] border-l-[10px] border-y-transparent border-l-paper" />
                      <span className="mt-1 block font-mono text-[0.54rem] tracking-[0.1em] text-paper">
                        MP4
                      </span>
                      <span className="mt-0.5 block font-mono text-[0.46rem] text-paper/45">
                        9:16
                      </span>
                    </div>
                  </div>
                </div>
              </article>
            </Reveal>

            <Reveal className="sm:col-span-1 lg:col-span-2" delay={100}>
              <article className="landing-card flex h-full flex-col rounded-[1.8rem] bg-mist p-6 text-ink sm:p-7">
                <p className="flex items-center gap-2.5 font-mono text-[0.62rem] tracking-[0.16em] text-cobalt-deep uppercase">
                  <span className="h-1.5 w-1.5 rounded-full bg-cobalt-deep" />
                  Changes in plain words
                </p>
                <h3 className="mt-3 font-editorial text-3xl leading-[0.94] tracking-[-0.025em] sm:text-4xl">
                  Ask for a change by voice or text.
                </h3>
                <p className="mt-4 text-sm leading-relaxed text-ink-soft">
                  Reopen a saved ad, edit it directly, or say what you want
                  different. Your language and saved details stay in place.
                </p>
                <div className="mt-7 space-y-2.5">
                  <div className="ml-5 rounded-2xl rounded-br-md bg-cobalt-deep px-4 py-2.5 font-sans text-sm font-medium text-paper">
                    Make it warmer and less salesy.
                  </div>
                  <div className="mr-3 rounded-2xl rounded-bl-md border border-ink/10 bg-white px-4 py-2.5 font-sans text-sm font-medium text-ink">
                    Updated · saved to history.
                  </div>
                </div>
              </article>
            </Reveal>

            <Reveal className="sm:col-span-2 lg:col-span-2" delay={160}>
              <article className="landing-card flex h-full flex-col rounded-[1.8rem] border border-paper/15 bg-night-soft p-6 text-paper sm:p-7">
                <p className="flex items-center gap-2.5 font-mono text-[0.62rem] tracking-[0.16em] text-mint uppercase">
                  <span className="h-1.5 w-1.5 rounded-full bg-mint" />
                  Yours in this browser
                </p>
                <h3 className="mt-3 font-editorial text-3xl leading-[0.94] tracking-[-0.025em] sm:text-4xl">
                  No login. No database.
                </h3>
                <p className="mt-4 text-sm leading-relaxed text-paper/60">
                  Projects and saved ads live in this browser&apos;s storage.
                  Reopen, duplicate or delete them whenever you like; ads stay
                  editable instead of locking into one format.
                </p>
                <div className="mt-7 rounded-2xl border border-paper/12 bg-paper/5 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-[0.6rem] tracking-[0.1em] text-paper/60 uppercase">
                      Saved ads
                    </span>
                    <span className="rounded-full bg-mint-soft px-2.5 py-1 font-mono text-[0.54rem] font-medium text-ink">
                      localStorage
                    </span>
                  </div>
                  <div className="mt-3 space-y-2">
                    {[
                      ['Diwali gifting', 'Reopen'],
                      ['New Year glow', 'Duplicate'],
                    ].map(([title, action]) => (
                      <div
                        key={title}
                        className="flex items-center justify-between rounded-xl border border-paper/8 bg-night/60 px-3 py-2.5 font-sans text-xs font-medium text-paper/70"
                      >
                        <span>{title}</span>
                        <span className="font-mono text-[0.56rem] tracking-[0.06em] text-mint uppercase">
                          {action}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            </Reveal>
          </div>
        </div>
      </section>

      <section
        id="languages"
        className="landing-section relative overflow-hidden bg-paper px-5 py-20 sm:px-8 sm:py-28 lg:px-12 lg:py-36"
      >
        <div className="relative mx-auto w-full max-w-[1400px]">
          <Reveal className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-end lg:gap-16">
            <div>
              <p className="flex items-center gap-3 font-mono text-[0.66rem] tracking-[0.18em] text-cobalt uppercase sm:text-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-cobalt" />
                03 · Made for your language
              </p>
              <h2 className="mt-4 font-editorial text-[clamp(3rem,6.6vw,6.6rem)] leading-[0.9] tracking-[-0.04em] text-ink">
                Write in the language
                <br />
                <span className="text-cobalt italic">
                  your customers read.
                </span>
              </h2>
            </div>
            <p className="max-w-xl text-base leading-relaxed text-ink-soft lg:pb-2 lg:text-lg">
              Choose an ad language once in your project profile. The ideas,
              captions, script and the text on your image and video ads follow
              it, with Noto fonts for Indian scripts. The interface stays in
              English. Voiceover audio is available in 11 languages; Maithili
              supports text and voice input.
            </p>
          </Reveal>

          <div className="mt-12 grid gap-8 sm:mt-16 lg:grid-cols-[0.62fr_1.38fr] lg:items-end lg:gap-16">
            <Reveal>
              <div className="flex items-end gap-5">
                <span className="font-condensed text-[9rem] leading-[0.72] text-cobalt sm:text-[13rem] lg:text-[16rem]">
                  12
                </span>
                <span className="pb-2 font-mono text-[0.62rem] leading-relaxed tracking-[0.12em] text-ink-soft uppercase sm:pb-4">
                  Ad
                  <br />
                  languages
                  <br />
                  one profile
                </span>
              </div>
              <p className="mt-4 max-w-xs border-t border-ink/15 pt-4 text-xs leading-relaxed text-ink-soft sm:text-sm">
                English and Hindi are verified first. Voice and writing are
                powered by Sarvam AI; the interface stays in English. Maithili
                supports ad text and voice input; Bulbul voiceover covers 11
                languages.
              </p>
            </Reveal>

            <Reveal delay={100}>
              <ul
                className="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
                aria-label="Supported languages"
              >
                {LANGUAGES.map((language) => {
                  const primary =
                    language.code === 'en' || language.code === 'hi'
                  return (
                    <li
                      key={language.code}
                      className={`landing-language group flex min-h-[4.5rem] items-center justify-between gap-3 rounded-2xl border px-4 py-4 transition-all duration-300 hover:-translate-y-0.5 sm:px-5 ${
                        primary
                          ? 'border-ink bg-ink text-paper hover:border-cobalt hover:bg-cobalt'
                          : 'border-ink/12 bg-white/55 text-ink hover:border-cobalt hover:bg-cobalt hover:text-paper'
                      }`}
                    >
                      <span
                        lang={language.code}
                        className="font-sans text-base leading-tight font-bold break-words sm:text-lg"
                      >
                        {language.label}
                      </span>
                      <span
                        className={`font-mono text-[0.58rem] tracking-[0.08em] uppercase transition-colors duration-300 group-hover:text-mint ${
                          primary ? 'text-mint' : 'text-ink-soft/65'
                        }`}
                      >
                        {language.code}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="landing-section border-t border-ink/10 bg-paper px-5 pb-20 sm:px-8 sm:pb-28 lg:px-12 lg:pb-36">
        <div className="mx-auto grid w-full max-w-[1400px] gap-8 md:grid-cols-3 md:gap-12">
          {[
            [
              'A',
              'Only your details',
              'AutoAd works from your saved project profile and recent ads. It will not invent prices, discounts, offers, product claims or urgency.',
            ],
            [
              'B',
              'You stay in control',
              'Every caption, script and visual can be edited before you share it. Nothing posts automatically to any platform.',
            ],
            [
              'C',
              'Clear when things fail',
              'Missing keys, rate limits, bad audio, a missing FFmpeg install or full browser storage all show a plain message instead of crashing.',
            ],
          ].map(([letter, title, body], index) => (
            <Reveal key={title} delay={index * 80}>
              <article className="landing-trust border-t border-ink/15 pt-5">
                <p className="flex items-center gap-3 font-mono text-[0.62rem] tracking-[0.12em] text-cobalt uppercase">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-cobalt/40 text-[0.62rem]">
                    {letter}
                  </span>
                  {title}
                </p>
                <p className="mt-4 max-w-md text-sm leading-relaxed text-ink-soft sm:text-base">
                  {body}
                </p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="landing-cta relative overflow-hidden bg-cobalt px-5 py-20 text-paper sm:px-8 sm:py-28 lg:px-12 lg:py-36">
        <div
          aria-hidden="true"
          className="landing-cta-sun absolute -top-24 -right-20 h-56 w-56 rounded-full bg-mint sm:-top-32 sm:-right-24 sm:h-[28rem] sm:w-[28rem]"
        >
          <span className="absolute inset-[18%] rounded-full border-2 border-dashed border-cobalt/30" />
          <span className="absolute inset-[38%] rounded-full border border-cobalt/25" />
        </div>
        <div
          aria-hidden="true"
          className="absolute -bottom-32 left-[14%] h-64 w-64 rounded-full border border-mint/20"
        />
        <Reveal className="relative mx-auto w-full max-w-[1400px]">
          <div className="flex items-center gap-3 font-mono text-[0.66rem] tracking-[0.16em] text-paper/75 uppercase sm:text-xs">
            <SparkIcon className="h-4 w-4 text-mint" />
            Ready when you are
          </div>
          <h2 className="mt-5 max-w-5xl font-editorial text-[clamp(3.5rem,8.4vw,8.8rem)] leading-[0.84] tracking-[-0.05em] text-balance">
            What are you
            <br />
            <span className="text-mint italic">posting for?</span>
          </h2>
          <p className="mt-7 max-w-xl text-base leading-relaxed text-paper/80 sm:text-lg">
            Save your business once. Then tell AutoAd the occasion and pick the
            idea that sounds like you.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <AppLink
              to="/projects/new"
              className="group inline-flex min-h-13 items-center justify-center gap-3 rounded-full bg-ink px-6 py-3.5 text-base font-semibold text-paper transition-all hover:-translate-y-0.5 hover:bg-night focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
            >
              Create a project
              <span className="grid h-8 w-8 place-items-center rounded-full bg-paper text-ink transition-transform group-hover:rotate-45">
                <ArrowIcon className="h-4 w-4" />
              </span>
            </AppLink>
            <AppLink
              to="/projects"
              className="inline-flex min-h-13 items-center justify-center rounded-full border border-paper/40 px-6 py-3.5 text-base font-semibold text-paper transition-colors hover:bg-paper/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper"
            >
              Open my projects
            </AppLink>
          </div>
        </Reveal>

        <div
          className="landing-cta-strip relative -mx-5 -mb-20 mt-16 overflow-hidden border-t border-paper/15 py-5 sm:-mx-8 sm:-mb-28 lg:-mx-12 lg:-mb-36 lg:py-6"
          aria-hidden="true"
        >
          <div className="landing-cta-track flex w-max items-center">
            {[0, 1].map((copy) => (
              <div
                key={copy}
                className="flex shrink-0 items-center gap-8 pr-8 font-condensed text-3xl tracking-[0.02em] text-paper/15 uppercase sm:text-5xl lg:text-6xl"
              >
                {['Say it', 'Pick an idea', 'Post it', 'Share it'].map((item) => (
                  <span key={item} className="flex items-center gap-8">
                    {item}
                    <SparkIcon className="h-5 w-5 text-mint/80 sm:h-6 sm:w-6" />
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}

export default LandingPage
