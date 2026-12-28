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

function CandleArt() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 360"
      className="hero-poster-art absolute inset-0 h-full w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id="hero-candle-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0a2544" />
          <stop offset="0.55" stopColor="#1a3155" />
          <stop offset="1" stopColor="#3c2a1d" />
        </linearGradient>
        <radialGradient id="hero-candle-glow" cx="0.5" cy="0.38" r="0.5">
          <stop offset="0" stopColor="#ffd88a" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="#ffb347" stopOpacity="0.42" />
          <stop offset="1" stopColor="#ffb347" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hero-candle-jar" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff6e8" stopOpacity="0.96" />
          <stop offset="0.5" stopColor="#e8cfa8" stopOpacity="0.88" />
          <stop offset="1" stopColor="#b48557" stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id="hero-candle-flame" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#ff9f1c" />
          <stop offset="0.55" stopColor="#ffd166" />
          <stop offset="1" stopColor="#fff7d6" />
        </linearGradient>
      </defs>
      <rect width="360" height="360" fill="url(#hero-candle-bg)" />
      <circle cx="180" cy="148" r="154" fill="url(#hero-candle-glow)" />
      <circle cx="62" cy="76" r="2" fill="#ffd88a" opacity="0.7" />
      <circle cx="302" cy="108" r="2.5" fill="#ffd88a" opacity="0.55" />
      <circle cx="282" cy="58" r="1.7" fill="#fff7d6" opacity="0.6" />
      <ellipse cx="180" cy="296" rx="106" ry="18" fill="#0a1b33" opacity="0.45" />
      <rect x="112" y="188" width="136" height="108" rx="20" fill="url(#hero-candle-jar)" />
      <rect x="108" y="180" width="144" height="22" rx="10" fill="#3c2a1d" />
      <rect x="124" y="216" width="112" height="58" rx="8" fill="#f8efe1" opacity="0.92" />
      <rect x="144" y="230" width="72" height="5" rx="2.5" fill="#3c2a1d" opacity="0.85" />
      <rect x="156" y="244" width="48" height="4" rx="2" fill="#9a7a55" />
      <rect x="171" y="256" width="18" height="9" rx="4.5" fill="#d79b4b" />
      <path
        d="M180 150 C 194 166, 196 182, 180 190 C 164 182, 166 166, 180 150 Z"
        fill="url(#hero-candle-flame)"
      />
      <path
        d="M180 168 C 186 176, 187 183, 180 187 C 173 183, 174 176, 180 168 Z"
        fill="#fff7d6"
        opacity="0.9"
      />
      <rect x="178" y="189" width="4" height="14" rx="2" fill="#3c2a1d" />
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
    }, 4600)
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
    <figure className="hero-ad-shop relative mx-auto w-full max-w-[480px] select-none">
      <figcaption className="sr-only">
        AutoAd live phone preview looping through three steps: speaking the
        occasion New Year gifting for my candles, picking one of three idea
        chips, and showing a finished candle ad poster with a headline, play
        button and WhatsApp button.
      </figcaption>

      <div className="relative mx-auto mb-3 flex items-center justify-between px-2 text-sm font-medium text-paper/75">
        <span className="flex items-center gap-2">
          <span className="hero-live-dot h-2 w-2 rounded-full bg-mint" />
          AutoAd live preview
        </span>
        <span className="text-mint">
          0{shownScene + 1} / 0{SCENES.length}
        </span>
      </div>

      <div className="hero-phone relative mx-auto w-full max-w-[340px]">
        <span className="hero-phone-island" aria-hidden="true" />
        <span className="hero-phone-glow" aria-hidden="true" />
        <div className="hero-phone-screen">
          <div className="flex items-center justify-between px-1 text-sm font-medium text-paper/70">
            <span>AutoAd</span>
            <span>{SCENES[shownScene].label}</span>
          </div>

          <div className="relative mt-3 min-h-0 flex-1 overflow-hidden rounded-[26px] border border-white/10 bg-night">
            <span
              key={`beam-${shownScene}-${cycleKey}`}
              className="hero-wipe hero-phone-wipe pointer-events-none absolute inset-0 z-30"
              aria-hidden="true"
            />

            <section
              className={`landing-shop-scene hero-phone-scene ${
                shownScene === 0 ? 'is-active' : ''
              }`}
              aria-hidden={shownScene !== 0}
            >
              <div className="flex h-full flex-col p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-mint">
                    01 / {SCENES[0].label}
                  </span>
                  <span className="text-sm text-paper/70">30 sec max</span>
                </div>
                <p className="mt-5 font-editorial text-3xl leading-[1.02] text-paper">
                  “New Year gifting for my candles.”
                </p>
                <p className="mt-3 text-sm leading-relaxed text-paper/70">
                  Speak it or type it. AutoAd keeps your saved business facts.
                </p>
                <div className="mt-auto rounded-2xl border border-white/12 bg-white/[0.05] p-4">
                  <div className="flex h-16 items-end gap-1.5">
                    {VOICE_BARS.map((height, index) => (
                      <span
                        key={index}
                        className={`hero-voice-bar flex-1 rounded-full ${
                          index % 4 === 2 ? 'bg-paper' : 'bg-mint'
                        }`}
                        style={{
                          height: `${height}%`,
                          animationDelay: `${index * 0.06}s`,
                        }}
                      />
                    ))}
                  </div>
                  <div className="mt-4 flex items-center justify-between">
                    <span className="text-sm font-medium text-paper/75">
                      Recording occasion
                    </span>
                    <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-mint text-night">
                      <span className="hero-ring pointer-events-none absolute inset-0 rounded-full border border-mint/60" />
                      <MicIcon className="relative h-5 w-5" />
                    </span>
                  </div>
                </div>
              </div>
            </section>

            <section
              className={`landing-shop-scene hero-phone-scene ${
                shownScene === 1 ? 'is-active' : ''
              }`}
              aria-hidden={shownScene !== 1}
            >
              <div className="flex h-full flex-col p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-mint">
                    02 / {SCENES[1].label}
                  </span>
                  <span className="text-sm text-paper/70">3 ideas</span>
                </div>
                <p className="mt-4 text-2xl font-semibold tracking-tight text-paper">
                  Pick an angle
                </p>
                <div className="mt-5 grid gap-3">
                  {IDEA_ROWS.map(([title, reason], index) => (
                    <div
                      key={title}
                      className={`hero-idea-row flex items-center gap-3 rounded-2xl px-3.5 py-3 ${
                        index === 0
                          ? 'hero-idea-picked bg-mint text-night'
                          : 'border border-white/15 bg-white/[0.06] text-paper/85'
                      }`}
                      style={{ '--d': `${260 + index * 80}ms` }}
                    >
                      <span
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-semibold ${
                          index === 0
                            ? 'hero-idea-check bg-night text-mint'
                            : 'border border-white/25 text-paper/70'
                        }`}
                      >
                        {index === 0 ? <CheckIcon /> : index + 1}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-base font-semibold">
                          {title}
                        </span>
                        <span
                          className={`mt-0.5 block text-sm leading-snug ${
                            index === 0 ? 'text-night/75' : 'text-paper/65'
                          }`}
                        >
                          {reason}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-auto rounded-2xl border border-white/12 bg-white/[0.05] px-4 py-3 text-sm leading-relaxed text-paper/70">
                  Sarvam writes the caption, WhatsApp message, video script and
                  voiceover from the idea you choose.
                </p>
              </div>
            </section>

            <section
              className={`landing-shop-scene hero-phone-scene ${
                shownScene === 2 ? 'is-active' : ''
              }`}
              aria-hidden={shownScene !== 2}
            >
              <div className="hero-poster relative flex h-full flex-col justify-between overflow-hidden p-5 text-paper">
                <CandleArt />
                <div className="relative z-10 flex items-center justify-between gap-3">
                  <span className="rounded-full bg-paper/95 px-3 py-1.5 text-sm font-semibold text-ink">
                    Meera Candles
                  </span>
                  <span className="rounded-full bg-mint px-3 py-1.5 text-sm font-semibold text-night">
                    03 / {SCENES[2].tab}
                  </span>
                </div>

                <div className="relative z-10 mt-auto">
                  <div className="hero-poster-copy rounded-3xl bg-night/80 p-4 backdrop-blur-sm">
                    <p className="text-sm font-medium text-mint">
                      Handmade soy candles
                    </p>
                    <h3 className="mt-1 font-editorial text-[2.35rem] leading-[0.95] text-paper">
                      Light up
                      <br />
                      the year.
                    </h3>
                    <p className="mt-2 text-sm leading-snug text-paper/80">
                      A warm New Year gift, made in small batches.
                    </p>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-hidden="true"
                      className="hero-poster-play inline-flex items-center gap-2 rounded-full bg-paper px-4 py-2.5 text-sm font-semibold text-ink"
                    >
                      <span className="grid h-6 w-6 place-items-center rounded-full bg-cobalt text-paper">
                        <span className="ml-0.5 block h-0 w-0 border-y-[4px] border-l-[6px] border-y-transparent border-l-paper" />
                      </span>
                      Play video
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-hidden="true"
                      className="hero-poster-whatsapp inline-flex items-center gap-2 rounded-full bg-[#25d366] px-4 py-2.5 text-sm font-semibold text-[#063d1e]"
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        className="h-5 w-5"
                      >
                        <path d="M12.04 2a9.86 9.86 0 0 0-8.5 14.86L2 22l5.28-1.5A9.85 9.85 0 1 0 12.04 2Zm0 17.9a8 8 0 0 1-4.08-1.12l-.3-.18-3.13.9.9-3.05-.2-.31a8.06 8.06 0 1 1 6.81 3.76Zm4.42-6.03c-.24-.12-1.44-.71-1.66-.79-.22-.08-.38-.12-.54.12-.16.24-.62.79-.76.95-.14.16-.28.18-.52.06-.24-.12-1.02-.38-1.94-1.2-.72-.64-1.2-1.43-1.34-1.67-.14-.24-.02-.37.1-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.3-.74-1.78-.2-.46-.4-.4-.54-.4h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.7 2.6 4.12 3.64.58.25 1.03.4 1.38.51.58.18 1.11.16 1.53.1.47-.07 1.44-.59 1.64-1.16.2-.57.2-1.06.14-1.16-.06-.1-.22-.16-.46-.28Z" />
                      </svg>
                      WhatsApp
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </div>

          <div className="mt-3 flex items-center justify-between px-1 text-sm text-paper/70">
            <span>Caption · Voiceover · Image · Video</span>
            <span className="text-mint">Ready</span>
          </div>
        </div>
      </div>

      <div
        className="relative mx-auto mt-4 grid w-full max-w-[400px] grid-cols-3 gap-3"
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
              className={`hero-tab group relative min-h-11 rounded-xl px-2 pb-3 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-mint ${
                active ? 'text-mint' : 'text-paper/60 hover:text-paper'
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span>0{index + 1}</span>
                <span
                  className={`h-2 w-2 rounded-full transition-colors ${
                    active ? 'bg-mint' : 'bg-paper/25 group-hover:bg-paper/60'
                  }`}
                />
              </span>
              <span className="mt-1 block">{scene.tab}</span>
              {active && !reducedMotion ? (
                <span
                  key={`${shownScene}-${cycleKey}`}
                  className="hero-scene-progress"
                  style={{ animationPlayState: paused ? 'paused' : 'running' }}
                />
              ) : null}
            </button>
          )
        })}
        <span
          className="pointer-events-none absolute right-0 bottom-0 left-0 h-px bg-paper/15"
          aria-hidden="true"
        />
      </div>
    </figure>
  )
}
