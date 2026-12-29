import { useEffect, useMemo, useRef, useState } from 'react'

const FILTERS = [
  { id: 'original', label: 'Original', css: 'none' },
  { id: 'warm', label: 'Warm', css: 'saturate(1.16) sepia(0.16) contrast(1.04)' },
  { id: 'crisp', label: 'Crisp', css: 'contrast(1.12) saturate(1.08)' },
  { id: 'bright', label: 'Bright', css: 'brightness(1.09) contrast(1.03)' },
  { id: 'vintage', label: 'Vintage', css: 'sepia(0.32) contrast(0.96) brightness(1.02)' },
  { id: 'bw', label: 'B&W', css: 'grayscale(1) contrast(1.14)' },
]

const BANNER_THEMES = [
  { id: 'cream', label: 'Cream', bg: 'rgba(255, 250, 240, 0.94)', text: '#1d2a23' },
  { id: 'forest', label: 'Forest', bg: 'rgba(24, 38, 31, 0.92)', text: '#fffaf0' },
  { id: 'coral', label: 'Coral', bg: 'rgba(183, 77, 52, 0.93)', text: '#fffaf0' },
  { id: 'amber', label: 'Amber', bg: 'rgba(240, 194, 89, 0.95)', text: '#1d2a23' },
  { id: 'scrim', label: 'Soft Dark', bg: 'rgba(16, 22, 18, 0.72)', text: '#fffaf0' },
]

const POSITIONS = [
  { id: 'off', label: 'No overlay' },
  { id: 'bottom', label: 'Bottom' },
  { id: 'top', label: 'Top' },
  { id: 'center', label: 'Center' },
]

const SIZES = [
  { id: 'sm', label: 'S', factor: 0.042 },
  { id: 'md', label: 'M', factor: 0.055 },
  { id: 'lg', label: 'L', factor: 0.068 },
]

function wrapCanvasLines(ctx, text, maxWidth, maxLines = 4) {
  const paragraphs = String(text || '').split('\n')
  const lines = []
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean)
    if (!words.length) continue
    let current = words[0]
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate
      } else {
        lines.push(current)
        current = words[i]
        if (lines.length >= maxLines) break
      }
    }
    if (lines.length < maxLines) lines.push(current)
    if (lines.length >= maxLines) break
  }
  return lines.slice(0, maxLines)
}

function drawEditedPoster(canvas, image, options) {
  const size = 1080
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const filter = FILTERS.find((item) => item.id === options.filter) || FILTERS[0]
  ctx.clearRect(0, 0, size, size)
  ctx.save()
  ctx.fillStyle = '#f7f1e5'
  ctx.fillRect(0, 0, size, size)
  ctx.filter = filter.css

  const scale = Math.max(size / image.naturalWidth, size / image.naturalHeight)
  const drawW = image.naturalWidth * scale
  const drawH = image.naturalHeight * scale
  const dx = (size - drawW) / 2
  const dy = (size - drawH) / 2
  ctx.drawImage(image, dx, dy, drawW, drawH)
  ctx.restore()

  const text = String(options.text || '').trim()
  if (!text || options.position === 'off') return

  const theme =
    BANNER_THEMES.find((item) => item.id === options.theme) || BANNER_THEMES[0]
  const sizeSpec = SIZES.find((item) => item.id === options.size) || SIZES[1]
  const fontSize = Math.round(size * sizeSpec.factor)
  const lineHeight = Math.round(fontSize * 1.28)
  const padX = Math.round(size * 0.065)
  const padY = Math.round(size * 0.04)
  const maxTextWidth = size - padX * 2 - 40

  ctx.save()
  ctx.font = `700 ${fontSize}px "Noto Sans", "Noto Sans Devanagari", system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  const lines = wrapCanvasLines(ctx, text, maxTextWidth, 4)
  if (!lines.length) {
    ctx.restore()
    return
  }

  const subText = String(options.subtext || '').trim()
  const subFontSize = Math.round(fontSize * 0.56)
  const subGap = subText ? Math.round(fontSize * 0.35) : 0
  const blockH =
    lines.length * lineHeight +
    (subText ? subFontSize * 1.3 + subGap : 0) +
    padY * 2

  const margin = Math.round(size * 0.05)
  let boxY = size - blockH - margin
  if (options.position === 'top') boxY = margin
  if (options.position === 'center') boxY = Math.round((size - blockH) / 2)

  const boxX = margin
  const boxW = size - margin * 2
  const radius = 34

  ctx.fillStyle = theme.bg
  ctx.beginPath()
  ctx.moveTo(boxX + radius, boxY)
  ctx.arcTo(boxX + boxW, boxY, boxX + boxW, boxY + blockH, radius)
  ctx.arcTo(boxX + boxW, boxY + blockH, boxX, boxY + blockH, radius)
  ctx.arcTo(boxX, boxY + blockH, boxX, boxY, radius)
  ctx.arcTo(boxX, boxY, boxX + boxW, boxY, radius)
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = theme.text
  let cursorY = boxY + padY + lineHeight / 2
  for (const line of lines) {
    ctx.fillText(line, size / 2, cursorY, maxTextWidth)
    cursorY += lineHeight
  }

  if (subText) {
    ctx.font = `600 ${subFontSize}px "Noto Sans", "Noto Sans Devanagari", system-ui, sans-serif`
    ctx.globalAlpha = 0.88
    ctx.fillText(
      subText,
      size / 2,
      cursorY - lineHeight / 2 + subGap + subFontSize * 0.65,
      maxTextWidth,
    )
  }
  ctx.restore()
}

export default function PosterEditor({
  sourceBlob,
  defaultHeadline = '',
  defaultSubtext = '',
  onApply,
  onReset,
  onClose,
  canReset = false,
}) {
  const [text, setText] = useState(defaultHeadline)
  const [subtext, setSubtext] = useState(defaultSubtext)
  const [position, setPosition] = useState('bottom')
  const [theme, setTheme] = useState('cream')
  const [size, setSize] = useState('md')
  const [filter, setFilter] = useState('original')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const canvasRef = useRef(null)
  const imageRef = useRef(null)
  const [loaded, setLoaded] = useState(false)

  const options = useMemo(
    () => ({ text, subtext, position, theme, size, filter }),
    [text, subtext, position, theme, size, filter],
  )

  useEffect(() => {
    if (!sourceBlob) return undefined
    let active = true
    const url = URL.createObjectURL(sourceBlob)
    const img = new Image()
    img.onload = () => {
      if (!active) return
      imageRef.current = img
      setLoaded(true)
      setError('')
    }
    img.onerror = () => {
      if (!active) return
      setError('Could not load this poster for editing.')
    }
    img.src = url
    return () => {
      active = false
      URL.revokeObjectURL(url)
    }
  }, [sourceBlob])

  useEffect(() => {
    if (!loaded || !canvasRef.current || !imageRef.current) return
    drawEditedPoster(canvasRef.current, imageRef.current, options)
  }, [loaded, options])

  async function handleApply() {
    if (!canvasRef.current || busy) return
    setBusy(true)
    setError('')
    try {
      const blob = await new Promise((resolve, reject) => {
        canvasRef.current.toBlob(
          (result) =>
            result ? resolve(result) : reject(new Error('Export failed.')),
          'image/png',
        )
      })
      await onApply?.(blob)
    } catch {
      setError('Could not save your poster edits. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-4 rounded-2xl border border-ink/15 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-3">
        <div>
          <p className="text-xs font-bold tracking-[0.12em] text-coral-deep uppercase">
            Quick poster editor · Zero AI credits used
          </p>
          <p className="mt-0.5 text-sm text-ink-soft">
            Fix text, add your price or handle, or adjust the mood right here.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full border border-ink/15 px-3 py-1.5 text-xs font-semibold text-ink-soft hover:bg-paper-deep/60 hover:text-ink"
        >
          Close
        </button>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
        <div className="overflow-hidden rounded-xl border border-ink/12 bg-paper">
          <canvas
            ref={canvasRef}
            className="block aspect-square w-full object-contain"
            aria-label="Live edited poster preview"
          />
        </div>

        <div className="grid gap-3">
          <div>
            <label
              htmlFor="poster-edit-text"
              className="block text-xs font-bold tracking-wide text-ink uppercase"
            >
              Overlay headline / offer
            </label>
            <textarea
              id="poster-edit-text"
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 120))}
              placeholder="e.g. Festive Gift Box · ₹499"
              className="mt-1 w-full resize-none rounded-xl border border-ink/15 bg-paper-light/60 px-3 py-2 text-sm text-ink focus:border-cobalt focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="poster-edit-subtext"
              className="block text-xs font-bold tracking-wide text-ink uppercase"
            >
              Handle / CTA line (optional)
            </label>
            <input
              id="poster-edit-subtext"
              type="text"
              value={subtext}
              onChange={(e) => setSubtext(e.target.value.slice(0, 80))}
              placeholder="e.g. DM @yourbrand to order"
              className="mt-1 w-full rounded-xl border border-ink/15 bg-paper-light/60 px-3 py-2 text-sm text-ink focus:border-cobalt focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {POSITIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPosition(item.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  position === item.id
                    ? 'bg-ink text-paper'
                    : 'border border-ink/15 bg-paper-light text-ink-soft hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
            <div className="ml-auto flex gap-1">
              {SIZES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSize(item.id)}
                  className={`rounded-full px-2.5 py-1.5 text-xs font-bold transition-colors ${
                    size === item.id
                      ? 'bg-coral-deep text-white'
                      : 'border border-ink/15 bg-paper-light text-ink-soft'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {BANNER_THEMES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTheme(item.id)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  theme === item.id
                    ? 'ring-2 ring-ink ring-offset-1'
                    : 'border border-ink/15'
                }`}
                style={{ backgroundColor: item.bg, color: item.text }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                  filter === item.id
                    ? 'bg-[#2c6e5d] text-white'
                    : 'border border-ink/15 bg-white text-ink-soft hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {error ? <p className="text-xs font-medium text-red-700">{error}</p> : null}

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleApply}
              disabled={!loaded || busy}
              className="ui-primary inline-flex min-h-10 items-center justify-center rounded-full px-5 py-2 text-xs font-bold disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Apply edits'}
            </button>
            {canReset ? (
              <button
                type="button"
                onClick={onReset}
                disabled={busy}
                className="ui-secondary inline-flex min-h-10 items-center justify-center rounded-full border border-ink/15 bg-white px-4 py-2 text-xs font-semibold text-ink"
              >
                Reset to original
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
