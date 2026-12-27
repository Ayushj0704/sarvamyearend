import { useEffect, useRef, useState } from 'react'
import { BrandMark } from '../../components/BrandLogo.jsx'
import { SPLASH_STORAGE_KEY } from './introStorage.js'

const WORD = ['A', 'u', 't', 'o', 'A', 'd']
const WAVE_BARS = [34, 62, 46, 88, 54, 96, 70, 100, 58, 82, 44, 72, 38, 64, 48, 78]

export default function BrandSplashPage({ onReveal, onFinish }) {
  const [count, setCount] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const revealCalled = useRef(false)
  const finished = useRef(false)
  const finishTimer = useRef(0)
  const revealTimer = useRef(0)
  const skipRef = useRef(() => {})
  const onRevealRef = useRef(onReveal)
  const onFinishRef = useRef(onFinish)

  useEffect(() => {
    onRevealRef.current = onReveal
    onFinishRef.current = onFinish
  }, [onReveal, onFinish])

  useEffect(() => {
    const root = document.documentElement
    const previousOverflow = root.style.overflow
    const previousBodyOverflow = document.body.style.overflow
    root.style.overflow = 'hidden'
    document.body.style.overflow = 'hidden'

    try {
      window.sessionStorage.setItem(SPLASH_STORAGE_KEY, '1')
    } catch {
      // Storage can be blocked; the splash still dismisses normally.
    }

    const startedAt = performance.now()
    let frame = 0
    const tick = (now) => {
      if (finished.current) return
      const progress = Math.min(1, (now - startedAt) / 1250)
      setCount(Math.round(progress * 100))
      if (progress < 1) frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)

    const beginReveal = () => {
      if (revealCalled.current || finished.current) return
      revealCalled.current = true
      setLeaving(true)
      onRevealRef.current?.()
    }

    const finishNow = () => {
      if (finished.current) return
      finished.current = true
      window.clearTimeout(revealTimer.current)
      window.clearTimeout(finishTimer.current)
      onFinishRef.current?.()
    }

    const skip = () => {
      if (finished.current) return
      if (revealCalled.current) {
        finishNow()
        return
      }
      beginReveal()
      window.clearTimeout(revealTimer.current)
      window.clearTimeout(finishTimer.current)
      finishTimer.current = window.setTimeout(finishNow, 860)
    }

    skipRef.current = skip

    const handleKey = (event) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        skip()
      }
    }

    revealTimer.current = window.setTimeout(beginReveal, 1750)
    finishTimer.current = window.setTimeout(finishNow, 2680)
    window.addEventListener('keydown', handleKey)

    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(revealTimer.current)
      window.clearTimeout(finishTimer.current)
      window.removeEventListener('keydown', handleKey)
      root.style.overflow = previousOverflow
      document.body.style.overflow = previousBodyOverflow
    }
  }, [])

  const skip = () => skipRef.current()

  return (
    <div
      className={`brand-splash ${leaving ? 'is-leaving' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to AutoAd"
      onClick={skip}
    >
      <div className="brand-splash-panels" aria-hidden="true">
        {[0, 1, 2, 3].map((index) => (
          <span
            key={index}
            className={`brand-splash-panel brand-splash-panel-${index}`}
            style={{ '--panel-delay': `${index * 70}ms` }}
          />
        ))}
      </div>
      <div className="brand-splash-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="brand-splash-glow pointer-events-none absolute" aria-hidden="true" />
      <div className="brand-splash-awning" aria-hidden="true">
        <svg viewBox="0 0 1200 70" preserveAspectRatio="none" className="block h-full w-full">
          <path
            d="M0 0h1200v34c-25 0-25 26-50 26s-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26Z"
            fill="var(--color-mint)"
          />
        </svg>
      </div>
      <div className="brand-splash-awning brand-splash-awning-bottom" aria-hidden="true">
        <svg viewBox="0 0 1200 70" preserveAspectRatio="none" className="block h-full w-full">
          <path
            d="M0 0h1200v34c-25 0-25 26-50 26s-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26-25 26-50 26-25-26-50-26Z"
            fill="var(--color-mint-soft)"
          />
        </svg>
      </div>

      <div className="brand-splash-content">
        <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[0.6rem] tracking-[0.16em] text-paper/60 uppercase sm:text-[0.66rem]">
          <span className="flex items-center gap-2.5">
            <span className="h-1.5 w-1.5 rounded-full bg-mint" />
            Welcome to AutoAd
          </span>
          <span className="hidden sm:inline">
            Homepreneurs · Social sellers · Solopreneurs
          </span>
        </div>

        <div className="brand-splash-stage relative flex flex-1 items-center justify-center py-4">
          <div className="brand-splash-halo" aria-hidden="true" />
          <div className="brand-splash-rings" aria-hidden="true">
            <span className="brand-splash-ring brand-splash-ring-1" />
            <span className="brand-splash-ring brand-splash-ring-2" />
            <span className="brand-splash-ring brand-splash-ring-3" />
            <svg className="brand-splash-seal" viewBox="0 0 320 320">
              <defs>
                <path
                  id="splash-seal-path"
                  d="M 160,160 m -130,0 a 130,130 0 1,1 260,0 a 130,130 0 1,1 -260,0"
                />
              </defs>
              <g className="brand-splash-seal-rotate">
                <text className="brand-splash-seal-text">
                  <textPath href="#splash-seal-path" startOffset="0">
                    AUTOAD · SAY IT · PICK IT · POST IT · AUTOAD · SAY IT · PICK IT · POST IT ·
                  </textPath>
                </text>
              </g>
            </svg>
            <span className="brand-splash-orbit brand-splash-orbit-1" />
            <span className="brand-splash-orbit brand-splash-orbit-2" />
          </div>

          <div className="brand-splash-lockup relative flex flex-col items-center">
            <span className="brand-splash-sheen" aria-hidden="true" />
            <div className="brand-splash-mark-wrap">
              <span className="brand-splash-mark-glow" aria-hidden="true" />
              <BrandMark className="brand-splash-mark h-20 w-20 sm:h-28 sm:w-28" />
            </div>
            <div
              className="brand-wordmark brand-splash-wordmark mt-5 flex text-[clamp(4rem,12vw,8.5rem)]"
              aria-label="AutoAd"
            >
              {WORD.map((char, index) => (
                <span
                  key={`${char}-${index}`}
                  className="brand-splash-char inline-block overflow-hidden pb-[0.08em]"
                  aria-hidden="true"
                >
                  <span
                    className="brand-splash-char-inner inline-block"
                    style={{ '--char-delay': `${240 + index * 85}ms` }}
                  >
                    {char}
                  </span>
                </span>
              ))}
            </div>
            <p className="brand-splash-tagline relative mt-2 font-mono text-[0.6rem] tracking-[0.2em] text-mint uppercase sm:text-[0.68rem]">
              Say the occasion. Get the ad.
            </p>
            <div className="brand-splash-bars relative mt-7 flex h-7 items-end gap-1.5" aria-hidden="true">
              {WAVE_BARS.map((height, index) => (
                <span
                  key={index}
                  style={{ height: `${height}%`, animationDelay: `${index * 0.065}s` }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-end justify-between gap-4">
          <p
            className="brand-splash-counter font-condensed text-[clamp(4.5rem,12vw,8.5rem)] leading-[0.72] text-paper tabular-nums"
            aria-label={`Loading ${count} percent`}
          >
            {String(count).padStart(3, '0')}
            <span className="ml-2 font-mono text-xs tracking-[0.12em] text-mint/80">
              / 100
            </span>
          </p>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              skip()
            }}
            className="mb-1 inline-flex min-h-11 items-center rounded-full border border-paper/25 px-4 py-2 font-mono text-[0.62rem] tracking-[0.12em] text-paper/75 uppercase transition-colors hover:border-mint hover:text-mint focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-mint"
          >
            Skip intro
          </button>
        </div>
      </div>
    </div>
  )
}
