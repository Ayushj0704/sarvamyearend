import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from '../../lib/useReducedMotion.js'
import { Reveal } from './LandingReveal.jsx'

const VIDEO_SRC = '/autoad/AutoAd_video.mp4'
const POSTER_SRC = '/autoad/AutoAd_video_poster.jpg'

function PlaySeal({ className = '' }) {
  return (
    <svg viewBox="0 0 140 140" className={className} aria-hidden="true">
      <defs>
        <path
          id="film-seal-path"
          d="M 70,70 m -52,0 a 52,52 0 1,1 104,0 a 52,52 0 1,1 -104,0"
        />
      </defs>
      <circle cx="70" cy="70" r="69" fill="var(--color-mint)" />
      <circle
        cx="70"
        cy="70"
        r="61"
        fill="none"
        stroke="rgba(6,71,165,0.28)"
        strokeWidth="1"
      />
      <g className="landing-film-seal-ring">
        <text className="landing-film-seal-text">
          <textPath href="#film-seal-path" startOffset="0">
            AUTOAD IN MOTION · WATCH THE FILM ·
          </textPath>
        </text>
      </g>
      <circle cx="70" cy="70" r="34" fill="var(--color-cobalt)" />
      <path d="M64 57l20 13-20 13V57Z" fill="var(--color-paper)" />
    </svg>
  )
}

export default function LandingFilm() {
  const videoRef = useRef(null)
  const frameRef = useRef(null)
  const reducedMotion = useReducedMotion()
  const [started, setStarted] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const node = frameRef.current
    const video = videoRef.current
    if (!node || !video || typeof IntersectionObserver === 'undefined') return undefined
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting) && !video.paused) {
          video.pause()
        }
      },
      { threshold: 0.15 },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const startVideo = () => {
    const video = videoRef.current
    if (!video) return
    setError('')
    setStarted(true)
    const attempt = video.play()
    if (attempt && typeof attempt.catch === 'function') {
      attempt.catch(() => {
        setError('Use the video controls to play the film.')
      })
    }
  }

  return (
    <section
      id="film"
      className="landing-film landing-section relative overflow-hidden bg-night px-5 py-20 text-paper sm:px-8 sm:py-28 lg:px-12 lg:py-36"
    >
      <div className="landing-grid-bg pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -top-24 left-1/2 h-80 w-[44rem] -translate-x-1/2 rounded-full bg-cobalt/35 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto w-full max-w-[1400px]">
        <Reveal className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-16">
          <div className="max-w-4xl">
            <p className="flex items-center gap-3 font-mono text-[0.66rem] tracking-[0.18em] text-mint uppercase sm:text-xs">
              <span className="h-1.5 w-1.5 rounded-full bg-mint" />
              Watch AutoAd in motion
            </p>
            <h2 className="mt-4 font-editorial text-[clamp(3rem,6.6vw,6.6rem)] leading-[0.9] tracking-[-0.04em] text-paper">
              See one thought
              <br />
              <span className="text-mint-soft italic">become a finished ad.</span>
            </h2>
          </div>
          <p className="max-w-sm text-base leading-relaxed text-paper/65 lg:pb-2 lg:text-right">
            A short walkthrough of AutoAd, from describing the occasion to
            picking an idea and getting words, voice, image and video ready to
            share.
          </p>
        </Reveal>

        <Reveal delay={100} className="mt-12 sm:mt-16">
          <div ref={frameRef} className="landing-film-stage relative mx-auto max-w-[1080px]">
            <div
              className="pointer-events-none absolute -inset-3 rounded-[2rem] border border-mint/20 sm:-inset-4 sm:rounded-[2.4rem]"
              aria-hidden="true"
            />
            <div className="landing-film-frame relative overflow-hidden rounded-[1.5rem] bg-cobalt-deep p-2 sm:rounded-[2rem] sm:p-3">
              <div className="relative aspect-video overflow-hidden rounded-[1.1rem] bg-night sm:rounded-[1.5rem]">
                <video
                  ref={videoRef}
                  src={VIDEO_SRC}
                  poster={POSTER_SRC}
                  preload="metadata"
                  playsInline
                  controls={started || reducedMotion}
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onEnded={() => setPlaying(false)}
                  className="h-full w-full object-cover"
                  aria-label="AutoAd product walkthrough video"
                >
                  Your browser cannot play this video. You can download it from
                  the AutoAd landing page instead.
                </video>

                {!started && !reducedMotion ? (
                  <div className="landing-film-cover absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-t from-night/75 via-night/20 to-night/10">
                    <button
                      type="button"
                      onClick={startVideo}
                      aria-label="Play the AutoAd demo film"
                      className="landing-film-play group relative grid h-24 w-24 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-mint sm:h-32 sm:w-32"
                    >
                      <PlaySeal className="landing-film-seal h-full w-full drop-shadow-[0_14px_28px_rgba(2,12,28,0.45)]" />
                      <span className="sr-only">Play film with sound</span>
                    </button>
                    <p className="mt-5 rounded-full border border-paper/25 bg-night/70 px-4 py-2 font-mono text-[0.6rem] tracking-[0.14em] text-paper/85 uppercase backdrop-blur-sm sm:text-[0.66rem]">
                      Play film · under a minute
                    </p>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 font-mono text-[0.6rem] tracking-[0.14em] text-paper/50 uppercase sm:mt-6 sm:text-[0.66rem]">
              <span>AutoAd, start to finish</span>
              <span className="flex items-center gap-2 text-mint/80">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${playing ? 'bg-mint' : 'bg-mint/40'}`}
                  aria-hidden="true"
                />
                {playing ? 'Playing' : 'Ready when you are'}
              </span>
            </div>
            {error ? (
              <p role="status" className="mt-3 text-sm text-mint-soft">
                {error}
              </p>
            ) : null}
          </div>
        </Reveal>
      </div>
    </section>
  )
}
