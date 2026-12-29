import { useEffect, useState } from 'react'
import { useReducedMotion } from '../../lib/useReducedMotion.js'

const SCENES = [
  { id: 'speak', tab: 'Say it', label: 'Voice or text' },
  { id: 'pick', tab: 'Pick an idea', label: 'Three angles' },
  { id: 'post', tab: 'Get the ad', label: 'Ready to share' },
]

const VOICE_BARS = [28, 54, 38, 76, 48, 92, 66, 100, 58, 82, 44, 70, 34, 60]
const IDEA_ROWS = [
  ['Gift the glow', 'A warm gifting angle'],
  ['A brighter table', 'Styled in a festive home'],
  ['Slow unboxing', 'A simple video script'],
]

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

function CheckIcon({ className = 'h-4 w-4' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className={className}>
      <path
        d="m4.5 10.5 3.4 3.4 7.6-8"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function PosterArt() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 520"
      className="absolute inset-0 h-full w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id="ed-poster-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f8e4af" />
          <stop offset="0.6" stopColor="#f5d3bd" />
          <stop offset="1" stopColor="#e8795c" />
        </linearGradient>
        <linearGradient id="ed-jar" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fffaf0" stopOpacity="0.98" />
          <stop offset="0.55" stopColor="#f1d9b8" stopOpacity="0.96" />
          <stop offset="1" stopColor="#c88d62" stopOpacity="0.95" />
        </linearGradient>
        <radialGradient id="ed-glow" cx="0.5" cy="0.42" r="0.5">
          <stop offset="0" stopColor="#fffaf0" stopOpacity="0.95" />
          <stop offset="0.55" stopColor="#f0c259" stopOpacity="0.35" />
          <stop offset="1" stopColor="#f0c259" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="360" height="520" fill="url(#ed-poster-bg)" />
      <circle cx="180" cy="212" r="138" fill="url(#ed-glow)" />
      <circle cx="180" cy="212" r="112" fill="#fffaf0" opacity="0.42" />
      <path d="M40 70c28-20 60-16 80 8-31 4-58 1-80-8Z" fill="#1f5145" opacity="0.35" />
      <path d="M322 110c-24-16-52-12-68 8 27 3 50 0 68-8Z" fill="#1f5145" opacity="0.28" />
      <circle cx="55" cy="184" r="5" fill="#fffaf0" opacity="0.75" />
      <circle cx="310" cy="226" r="3.5" fill="#fffaf0" opacity="0.65" />
      <ellipse cx="180" cy="380" rx="102" ry="16" fill="#8a3f2c" opacity="0.28" />
      <rect x="114" y="272" width="132" height="104" rx="19" fill="url(#ed-jar)" />
      <rect x="109" y="264" width="142" height="21" rx="10" fill="#3c2b21" />
      <rect x="124" y="300" width="112" height="55" rx="8" fill="#fffaf0" opacity="0.93" />
      <rect x="146" y="313" width="68" height="5" rx="2.5" fill="#3c2b21" opacity="0.85" />
      <rect x="158" y="326" width="44" height="4" rx="2" fill="#9a7a55" />
      <rect x="172" y="339" width="16" height="8" rx="4" fill="#d79b4b" />
      <path
        d="M180 228c14 16 16 32 0 40-16-8-14-24 0-40Z"
        fill="#e8795c"
      />
      <path
        d="M180 245c6 8 7 15 0 19-7-4-6-11 0-19Z"
        fill="#f0c259"
      />
      <rect x="178" y="267" width="4" height="8" rx="2" fill="#3c2b21" />
      <path d="M236 388c20-32 44-38 60-32-4 24-24 40-60 32Z" fill="#1f5145" opacity="0.82" />
      <path d="M242 390c18-18 32-27 48-31" fill="none" stroke="#fffaf0" strokeWidth="2" strokeLinecap="round" opacity="0.35" />
      <path d="M114 390c-16-24-36-28-48-23 3 19 20 30 48 23Z" fill="#2c6e5d" opacity="0.72" />
    </svg>
  )
}

export default function HeroAdShop() {
  const reducedMotion = useReducedMotion()
  const [activeScene, setActiveScene] = useState(0)
  const [cycleKey, setCycleKey] = useState(0)
  const [paused, setPaused] = useState(false)
  const shownScene = reducedMotion ? SCENES.length - 1 : activeScene

  useEffect(() => {
    if (reducedMotion || paused) return undefined
    const timer = window.setTimeout(() => {
      setActiveScene((current) => (current + 1) % SCENES.length)
      setCycleKey((current) => current + 1)
    }, 4800)
    return () => window.clearTimeout(timer)
  }, [activeScene, cycleKey, paused, reducedMotion])

  const chooseScene = (index) => {
    if (reducedMotion) return
    setActiveScene(index)
    setCycleKey((current) => current + 1)
  }

  const pauseOnHover = () => {
    if (
      !reducedMotion &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(hover: hover)').matches
    ) {
      setPaused(true)
    }
  }

  return (
    <figure className="relative mx-auto w-full max-w-[470px] select-none">
      <figcaption className="sr-only">
        AutoAd live phone preview looping through three steps: speaking the
        occasion New Year gifting for my candles, picking one of three idea
        chips, and showing a finished candle ad poster with a beta video button
        and WhatsApp share button.
      </figcaption>

      <div className="relative mx-auto mb-3 flex items-center justify-between px-3 text-sm font-semibold text-ink">
        <span className="inline-flex items-center gap-2">
          <span className="ed-live-dot h-2 w-2 rounded-full bg-coral-deep" />
          AutoAd live preview
        </span>
        <span className="font-mono text-sm text-ink-soft">
          0{shownScene + 1} / 0{SCENES.length}
        </span>
      </div>

      <div className="relative mx-auto w-full max-w-[332px]">
        <div className="ed-phone-shell relative mx-auto w-full">
          <span className="ed-phone-island" aria-hidden="true" />
          <div className="ed-phone-screen">
            <div className="flex items-center justify-between px-4 pt-3 pb-1 text-sm font-semibold text-ink-soft">
              <span className="text-ink">AutoAd</span>
              <span>{SCENES[shownScene].label}</span>
            </div>

            <div className="relative mt-1 min-h-0 flex-1 overflow-hidden rounded-[1.8rem] border border-ink/10 bg-paper-light">
              <span
                key={`beam-${shownScene}-${cycleKey}`}
                className="ed-phone-wipe pointer-events-none absolute inset-0 z-30"
                aria-hidden="true"
              />

              <section className={`ed-scene ${shownScene === 0 ? 'is-active' : ''}`} aria-hidden={shownScene !== 0}>
                <div className="flex h-full flex-col p-5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="rounded-full bg-[#f8e4af] px-3 py-1 text-sm font-bold text-ink">
                      01 / {SCENES[0].label}
                    </span>
                    <span className="text-sm font-medium text-ink-soft">30 sec max</span>
                  </div>
                  <p className="mt-5 font-editorial text-[2.25rem] leading-[0.97] tracking-[-0.02em] text-ink">
                    “New Year gifting for my candles.”
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                    Speak it or type it. AutoAd keeps your saved business facts
                    and prices close.
                  </p>
                  <div className="mt-auto rounded-[1.4rem] border border-ink/12 bg-paper p-4">
                    <div className="flex h-16 items-end gap-1.5">
                      {VOICE_BARS.map((height, index) => (
                        <span
                          key={index}
                          className={`ed-voice-bar flex-1 rounded-full ${
                            index % 4 === 2 ? 'bg-[#e8795c]' : index % 3 === 0 ? 'bg-[#f0c259]' : 'bg-[#1f5145]'
                          }`}
                          style={{
                            height: `${height}%`,
                            animationDelay: `${index * 0.06}s`,
                          }}
                        />
                      ))}
                    </div>
                    <div className="mt-4 flex items-center justify-between">
                      <span className="text-sm font-semibold text-ink">Recording occasion</span>
                      <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-paper">
                        <span className="ed-mic-ring pointer-events-none absolute inset-0 rounded-full border border-ink/40" />
                        <MicIcon className="relative h-5 w-5" />
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              <section className={`ed-scene ${shownScene === 1 ? 'is-active' : ''}`} aria-hidden={shownScene !== 1}>
                <div className="flex h-full flex-col bg-[#e4f0eb] p-5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="rounded-full bg-[#b9dce8] px-3 py-1 text-sm font-bold text-ink">
                      02 / {SCENES[1].label}
                    </span>
                    <span className="text-sm font-medium text-ink-soft">3 ideas</span>
                  </div>
                  <p className="mt-4 font-editorial text-3xl leading-none tracking-[-0.02em] text-ink">
                    Pick an angle
                  </p>
                  <div className="mt-4 grid gap-2.5">
                    {IDEA_ROWS.map(([title, reason], index) => (
                      <div
                        key={title}
                        className={`ed-idea-row flex items-center gap-3 rounded-2xl px-3 py-2.5 ${
                          index === 0
                            ? 'ed-idea-picked bg-ink text-paper'
                            : 'border border-ink/12 bg-paper-light text-ink'
                        }`}
                        style={{ '--d': `${220 + index * 90}ms` }}
                      >
                        <span
                          className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${
                            index === 0
                              ? 'bg-[#f0c259] text-ink'
                              : 'border border-ink/20 text-ink-soft'
                          }`}
                        >
                          {index === 0 ? <CheckIcon /> : index + 1}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-bold">{title}</span>
                          <span className={`mt-0.5 block text-sm leading-snug ${index === 0 ? 'text-paper/72' : 'text-ink-soft'}`}>
                            {reason}
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-auto rounded-2xl border border-ink/12 bg-paper-light/80 px-3.5 py-3 text-sm leading-relaxed text-ink-soft">
                    Sarvam writes the caption, WhatsApp message, video script and
                    voiceover from the idea you choose.
                  </p>
                </div>
              </section>

              <section className={`ed-scene ${shownScene === 2 ? 'is-active' : ''}`} aria-hidden={shownScene !== 2}>
                <div className="relative flex h-full flex-col justify-between overflow-hidden p-4 text-ink">
                  <PosterArt />
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#fffaf0]/95 px-3 py-1 text-sm font-bold text-ink shadow-sm">
                      Meera Candles
                    </span>
                    <span className="rounded-full bg-ink px-3 py-1 text-sm font-bold text-[#f0c259]">
                      Poster preview
                    </span>
                  </div>

                  <div className="relative z-10 mt-auto">
                    <div className="rounded-[1.4rem] border border-white/35 bg-[#fffaf0]/90 p-3.5 shadow-lg backdrop-blur-sm">
                      <p className="text-sm font-bold tracking-[0.04em] text-coral-deep uppercase">
                        Handmade soy candles
                      </p>
                      <h3 className="mt-1 font-editorial text-[2.45rem] leading-[0.9] tracking-[-0.03em] text-ink">
                        Light up
                        <br />
                        the year.
                      </h3>
                      <p className="mt-2 text-sm leading-snug text-ink/75">
                        A warm New Year gift, made in small batches.
                      </p>
                      <span className="mt-2 inline-block rounded-full bg-ink px-3 py-1 text-sm font-semibold text-paper">
                        Explore the gift set
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-hidden="true"
                        className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-full bg-[#fffaf0] px-3 py-2 text-sm font-bold text-ink shadow-sm"
                      >
                        <span className="grid h-6 w-6 place-items-center rounded-full bg-coral-deep text-paper">
                          <span className="ml-0.5 block h-0 w-0 border-y-[4px] border-l-[6px] border-y-transparent border-l-paper" />
                        </span>
                        Play beta video
                      </button>
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-hidden="true"
                        className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-[#25d366] px-3 py-2 text-sm font-bold text-[#063d1e] shadow-sm"
                      >
                        <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
                          <path d="M12.04 2a9.86 9.86 0 0 0-8.5 14.86L2 22l5.28-1.5A9.85 9.85 0 1 0 12.04 2Zm0 17.9a8 8 0 0 1-4.08-1.12l-.3-.18-3.13.9.9-3.05-.2-.31a8.06 8.06 0 1 1 6.81 3.76Zm4.42-6.03c-.24-.12-1.44-.71-1.66-.79-.22-.08-.38-.12-.54.12-.16.24-.62.79-.76.95-.14.16-.28.18-.52.06-.24-.12-1.02-.38-1.94-1.2-.72-.64-1.2-1.43-1.34-1.67-.14-.24-.02-.37.1-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.3-.74-1.78-.2-.46-.4-.4-.54-.4h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.7 2.6 4.12 3.64.58.25 1.03.4 1.38.51.58.18 1.11.16 1.53.1.47-.07 1.44-.59 1.64-1.16.2-.57.2-1.06.14-1.16-.06-.1-.22-.16-.46-.28Z" />
                        </svg>
                        Share
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            </div>

            <div className="flex items-center justify-between px-4 pt-2.5 pb-4 text-sm font-medium text-ink-soft">
              <span>Caption · Voice · Poster · Beta video</span>
              <span className="font-semibold text-coral-deep">Ready</span>
            </div>
          </div>
        </div>
      </div>

      <div
        className="relative mx-auto mt-5 grid w-full max-w-[390px] grid-cols-3 gap-2.5"
        role="group"
        aria-label="Preview the AutoAd flow"
        onMouseEnter={pauseOnHover}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={pauseOnHover}
        onBlurCapture={() => setPaused(false)}
      >
        {SCENES.map((scene, index) => {
          const active = shownScene === index
          return (
            <button
              key={scene.id}
              type="button"
              aria-pressed={active}
              onClick={() => chooseScene(index)}
              className={`ed-tab group relative min-h-12 rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cobalt ${
                active
                  ? 'border-ink/25 bg-paper-light text-ink shadow-[0_2px_0_rgba(29,42,35,0.12)]'
                  : 'border-transparent text-ink-soft hover:bg-paper-light/60 hover:text-ink'
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-mono">0{index + 1}</span>
                <span
                  className={`h-2 w-2 rounded-full transition-colors ${
                    active ? 'bg-coral-deep' : 'bg-ink/20 group-hover:bg-ink/45'
                  }`}
                />
              </span>
              <span className="mt-1 block">{scene.tab}</span>
              {active && !reducedMotion ? (
                <span
                  key={`${shownScene}-${cycleKey}`}
                  className="ed-scene-progress"
                  style={{ animationPlayState: paused ? 'paused' : 'running' }}
                />
              ) : null}
            </button>
          )
        })}
      </div>
    </figure>
  )
}
