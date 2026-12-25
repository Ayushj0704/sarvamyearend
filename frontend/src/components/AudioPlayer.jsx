import { useRef, useState } from 'react'
import { PauseIcon, PlayIcon } from './Icons.jsx'

function formatTime(value) {
  if (!Number.isFinite(value) || value < 0) return '0:00'
  const whole = Math.floor(value)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

export default function AudioPlayer({ src, label, ariaLabel, tone = 'light' }) {
  const audioRef = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [failed, setFailed] = useState(false)

  function syncDuration() {
    const audio = audioRef.current
    if (!audio) return
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      setDuration(audio.duration)
    }
  }

  async function togglePlayback() {
    const audio = audioRef.current
    if (!audio) return
    if (audio.paused) {
      if (Number.isFinite(audio.duration) && audio.currentTime >= audio.duration - 0.05) {
        audio.currentTime = 0
        setCurrentTime(0)
      }
      try {
        await audio.play()
      } catch {
        setFailed(true)
      }
    } else {
      audio.pause()
    }
  }

  function handleSeek(event) {
    const audio = audioRef.current
    const nextTime = Number(event.target.value)
    if (!Number.isFinite(nextTime)) return
    setCurrentTime(nextTime)
    if (audio && duration > 0) audio.currentTime = nextTime
  }

  function handleTimeUpdate(event) {
    const audio = event.currentTarget
    setCurrentTime(Number.isFinite(audio.currentTime) ? audio.currentTime : 0)
    syncDuration()
  }

  const isDark = tone === 'dark'
  const percent =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0
  const fillColor = isDark ? '#F5A623' : '#F26B1D'
  const trackColor = isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(30, 27, 24, 0.14)'
  const shellClass = isDark ? 'bg-white/[0.07]' : 'bg-paper'
  const labelClass = isDark ? 'text-cream/85' : 'text-ink/80'
  const timeClass = isDark ? 'text-cream/60' : 'text-ink/50'
  const buttonClass = isDark
    ? 'bg-ember text-white hover:bg-[#a93c08] focus-visible:ring-marigold/30'
    : 'bg-ink text-cream hover:bg-forest focus-visible:ring-ink/20'

  return (
    <div className={`flex items-center gap-3 rounded-2xl px-3.5 py-3 ${shellClass}`}>
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        aria-label={ariaLabel}
        className="hidden"
        onLoadedMetadata={syncDuration}
        onLoadedData={syncDuration}
        onCanPlay={syncDuration}
        onDurationChange={syncDuration}
        onTimeUpdate={handleTimeUpdate}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={(event) => {
          setPlaying(false)
          const audio = event.currentTarget
          if (Number.isFinite(audio.duration)) setCurrentTime(audio.duration)
        }}
        onError={() => setFailed(true)}
      />
      <button
        type="button"
        onClick={togglePlayback}
        aria-label={playing ? `Pause ${ariaLabel}` : `Play ${ariaLabel}`}
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition focus-visible:outline-none focus-visible:ring-4 ${buttonClass}`}
      >
        {playing ? (
          <PauseIcon className="h-[18px] w-[18px]" />
        ) : (
          <PlayIcon className="h-[18px] w-[18px] translate-x-[1px]" />
        )}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <span className={`truncate text-xs font-bold ${labelClass}`}>{label}</span>
          <span className={`shrink-0 text-[11px] font-semibold tabular-nums ${timeClass}`}>
            {formatTime(currentTime)} / {duration > 0 ? formatTime(duration) : '--:--'}
          </span>
        </div>
        {failed ? (
          <p
            className={`mt-1 text-xs font-semibold ${
              isDark ? 'text-[#FFB4A8]' : 'text-[#8F1D16]'
            }`}
          >
            Could not play this audio. Try creating it again.
          </p>
        ) : (
          <input
            type="range"
            min="0"
            max={duration > 0 ? duration : 1}
            step="0.01"
            value={duration > 0 ? Math.min(currentTime, duration) : 0}
            onChange={handleSeek}
            disabled={duration <= 0}
            aria-label={`Seek ${ariaLabel}`}
            className="audio-range mt-1"
            style={{
              backgroundImage: `linear-gradient(to right, ${fillColor} 0%, ${fillColor} ${percent}%, ${trackColor} ${percent}%, ${trackColor} 100%)`,
              '--range-thumb': fillColor,
            }}
          />
        )}
      </div>
    </div>
  )
}
