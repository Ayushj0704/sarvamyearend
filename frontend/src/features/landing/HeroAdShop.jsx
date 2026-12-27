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
const OUTPUTS = ['Caption', 'WhatsApp', 'Voiceover', 'Image ad', 'Video', 'Share']
const GLYPHS = ['अ', 'ব', 'ગ', 'ಕ', 'മ', 'ଓ', 'ਪ', 'த', 'త']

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

function CheckIcon({ className = 'h-3.5 w-3.5' }) {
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

function SignalThreads() {
  return (
    <svg
      viewBox="0 0 480 560"
      className="orbit-threads pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
      preserveAspectRatio="none"
    >
      <path className="orbit-thread orbit-thread-1" d="M240 258 C 170 210, 130 150, 112 108" />
      <path className="orbit-thread orbit-thread-2" d="M240 258 C 320 240, 358 238, 396 264" />
      <path className="orbit-thread orbit-thread-3" d="M240 258 C 190 330, 150 400, 132 470" />
      <circle cx="112" cy="108" r="3.5" fill="var(--color-mint)" />
      <circle cx="396" cy="264" r="3.5" fill="var(--color-mint)" />
      <circle cx="132" cy="470" r="3.5" fill="var(--color-mint)" />
    </svg>
  )
}

function OrbitCore({ activeScene }) {
  return (
    <div className="orbit-core-wrap" aria-hidden="true">
      <span className="orbit-core-aura" />
      <span className="orbit-core-ring orbit-core-ring-1" />
      <span className="orbit-core-ring orbit-core-ring-2" />
      <div className="orbit-core">
        <span className="orbit-core-kicker">Live occasion</span>
        <p className="orbit-core-quote">
          “New Year
          <br />
          gifting”
        </p>
        <span className="orbit-core-mic">
          <MicIcon className="h-4 w-4" />
        </span>
      </div>
      <span
        key={`pulse-${activeScene}`}
        className="orbit-pulse"
      />
    </div>
  )
}

export default function HeroAdShop() {
  const reducedMotion = useReducedMotion()
  const [activeScene, setActiveScene] = useState(0)
  const [cycleKey, setCycleKey] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (reducedMotion || paused) return undefined
    const timer = window.setTimeout(() => {
      setActiveScene((current) => (current + 1) % SCENES.length)
      setCycleKey((current) => current + 1)
    }, 4800)
    return () => window.clearTimeout(timer)
  }, [activeScene, cycleKey, paused, reducedMotion])

  const chooseScene = (index) => {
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
    <figure className="hero-ad-shop orbit-stage relative mx-auto w-full max-w-[480px] select-none">
      <figcaption className="sr-only">
        AutoAd Live Shop Window showing a spoken occasion at the centre of a
        signal orbit that branches into voice, three campaign ideas and a
        finished ad with caption, voiceover and video.
      </figcaption>

      <div className="orbit-glyphs" aria-hidden="true">
        {GLYPHS.map((glyph, index) => (
          <span
            key={glyph}
            className="orbit-glyph"
            style={{ '--i': index }}
          >
            {glyph}
          </span>
        ))}
      </div>

      <div className="relative mx-auto mb-2 flex items-center justify-between px-1 font-mono text-[0.56rem] tracking-[0.14em] text-paper/55 uppercase sm:text-[0.6rem]">
        <span className="flex items-center gap-2">
          <span className="hero-live-dot h-1.5 w-1.5 rounded-full bg-mint" />
          AutoAd Live Shop Window
        </span>
        <span className="text-mint">0{activeScene + 1} / 03</span>
      </div>

      <div className="orbit-canvas relative mx-auto w-full">
        <div className="orbit-ellipse orbit-ellipse-a" aria-hidden="true" />
        <div className="orbit-ellipse orbit-ellipse-b" aria-hidden="true" />
        <SignalThreads />
        <OrbitCore activeScene={activeScene} />

        <span
          key={`beam-${activeScene}-${cycleKey}`}
          className="hero-wipe orbit-beam pointer-events-none absolute inset-0 z-30"
          aria-hidden="true"
        />

        <section
          className={`landing-shop-scene orbit-card orbit-card-1 ${
            activeScene === 0 ? 'is-active' : ''
          }`}
        >
          <div className="flex h-full flex-col px-4 py-3.5">
            <div className="flex items-center justify-between font-mono text-[0.52rem] tracking-[0.13em] text-mint uppercase">
              <span>01 / {SCENES[0].label}</span>
              <span className="text-paper/45">30 sec max</span>
            </div>
            <p className="mt-2 font-editorial text-[1.45rem] leading-[0.95] text-paper sm:text-[1.7rem]">
              “New Year gifting for my candles.”
            </p>
            <div className="mt-auto flex items-end justify-between gap-3 pt-3">
              <div className="flex h-8 flex-1 items-end gap-1">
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
              <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-mint text-night">
                <span className="hero-ring pointer-events-none absolute inset-0 rounded-full border border-mint/60" />
                <MicIcon className="relative h-4 w-4" />
              </span>
            </div>
          </div>
        </section>

        <section
          className={`landing-shop-scene orbit-card orbit-card-2 ${
            activeScene === 1 ? 'is-active' : ''
          }`}
        >
          <div className="flex h-full flex-col px-4 py-3.5">
            <div className="flex items-center justify-between font-mono text-[0.52rem] tracking-[0.13em] text-mint uppercase">
              <span>02 / {SCENES[1].label}</span>
              <span className="text-paper/45">3 ideas</span>
            </div>
            <div className="mt-2.5 grid gap-1.5">
              {IDEA_ROWS.map(([title, reason], index) => (
                <div
                  key={title}
                  className={`hero-idea-row flex items-center gap-2 rounded-lg px-2.5 py-1.5 ${
                    index === 0
                      ? 'hero-idea-picked bg-mint text-night'
                      : 'border border-white/15 bg-white/[0.06] text-paper/75'
                  }`}
                  style={{ '--d': `${260 + index * 80}ms` }}
                >
                  <span
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-full font-mono text-[0.5rem] ${
                      index === 0
                        ? 'hero-idea-check bg-night text-mint'
                        : 'border border-white/20 text-paper/55'
                    }`}
                  >
                    {index === 0 ? <CheckIcon /> : index + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-sans text-[0.7rem] font-bold">
                      {title}
                    </span>
                    <span
                      className={`block truncate font-sans text-[0.56rem] ${
                        index === 0 ? 'text-night/70' : 'text-paper/45'
                      }`}
                    >
                      {reason}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section
          className={`landing-shop-scene orbit-card orbit-card-3 ${
            activeScene === 2 ? 'is-active' : ''
          }`}
        >
          <div className="flex h-full flex-col px-4 py-3.5">
            <div className="flex items-center justify-between font-mono text-[0.52rem] tracking-[0.13em] text-mint uppercase">
              <span>03 / {SCENES[2].label}</span>
              <span className="text-paper/55">Saved</span>
            </div>
            <div className="mt-2 flex min-h-0 flex-1 items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-editorial text-[1.5rem] leading-[0.9] text-paper sm:text-[1.8rem]">
                  Light up
                  <br />
                  <span className="text-mint italic">the year.</span>
                </p>
                <p className="mt-2 font-sans text-[0.58rem] text-paper/55">
                  Meera Candles
                </p>
              </div>
              <div className="hero-reel relative aspect-[9/16] w-[58px] shrink-0 overflow-hidden rounded-lg bg-mint text-night">
                <div className="absolute inset-1 overflow-hidden rounded-md bg-cobalt-deep">
                  <span className="hero-reel-scan pointer-events-none absolute inset-x-0 top-0 h-6 bg-gradient-to-b from-transparent via-mint/40 to-transparent" />
                  <span className="absolute top-1/2 left-1/2 grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-paper text-night">
                    <span className="ml-0.5 block h-0 w-0 border-y-[4px] border-l-[6px] border-y-transparent border-l-night" />
                  </span>
                </div>
              </div>
            </div>
            <div className="mt-2 overflow-hidden whitespace-nowrap border-t border-white/15 pt-1.5">
              <div className="hero-output-track inline-flex items-center gap-3 font-mono text-[0.48rem] tracking-[0.1em] text-paper/60 uppercase">
                {[...OUTPUTS, ...OUTPUTS].map((item, index) => (
                  <span key={`${item}-${index}`} className="inline-flex items-center gap-3">
                    {item}
                    <span className="text-mint">✦</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      <div
        className="relative mx-auto mt-1 grid w-full grid-cols-3 gap-2"
        role="group"
        aria-label="Preview the AutoAd flow"
        onMouseEnter={pauseOnHover}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={pauseOnHover}
        onBlurCapture={() => setPaused(false)}
      >
        {SCENES.map((scene, index) => {
          const active = activeScene === index
          return (
            <button
              key={scene.id}
              type="button"
              aria-pressed={active}
              onClick={() => chooseScene(index)}
              className={`hero-tab group relative pb-3 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-mint ${
                active ? 'text-mint' : 'text-paper/50 hover:text-paper'
              }`}
            >
              <span className="flex items-center justify-between font-mono text-[0.55rem] tracking-[0.14em] uppercase">
                0{index + 1}
                <span
                  className={`h-1.5 w-1.5 rounded-full transition-colors ${
                    active ? 'bg-mint' : 'bg-paper/20 group-hover:bg-paper/50'
                  }`}
                />
              </span>
              <span className="mt-1 block font-sans text-[0.72rem] font-semibold tracking-[-0.01em] sm:text-sm">
                {scene.tab}
              </span>
              {active ? (
                <span
                  key={`${activeScene}-${cycleKey}`}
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
