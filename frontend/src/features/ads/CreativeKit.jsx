import { useEffect, useId, useRef, useState } from 'react'
import { copyTextToClipboard } from '../../lib/share.js'
import { AD_LIMITS } from '../projects/model.js'

const PIECES = [
  {
    key: 'instagramCaption',
    tab: 'Instagram',
    title: 'Instagram caption',
    kicker: 'Social post preview',
    rows: 9,
    hint: 'Preview how followers will read your post. Edit freely, then save.',
  },
  {
    key: 'whatsappMessage',
    tab: 'WhatsApp',
    title: 'WhatsApp message',
    kicker: 'Chat message preview',
    rows: 8,
    hint: 'Short message ready to forward to customers or broadcast lists.',
  },
  {
    key: 'videoScript',
    tab: 'Video script',
    title: 'Video script',
    kicker: 'Scene by scene',
    rows: 10,
    hint: 'Beat-by-beat plan for your vertical beta video.',
  },
  {
    key: 'voiceoverScript',
    tab: 'Voiceover',
    title: 'Voiceover script',
    kicker: 'Spoken read',
    rows: 9,
    hint: 'Natural spoken copy for Sarvam Bulbul audio.',
  },
]

function initials(name) {
  const words = String(name || 'AutoAd').trim().split(/\s+/).slice(0, 2)
  return words.map((word) => word[0]?.toUpperCase() || '').join('') || 'A'
}

function Waveform() {
  const bars = [18, 42, 28, 68, 36, 84, 52, 96, 44, 72, 30, 56, 22, 40]
  return (
    <div className="ui-waveform" aria-hidden="true">
      {bars.map((height, index) => (
        <span key={index} style={{ height: `${height}%` }} />
      ))}
    </div>
  )
}

function EditorialPosterPlaceholder({ businessName, headline }) {
  const displayHeadline = String(headline || '').trim()
  return (
    <div className="ui-social-poster-art" aria-hidden="true">
      <svg
        viewBox="0 0 360 220"
        className="absolute inset-0 h-full w-full"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <radialGradient id="ck-sun" cx="78%" cy="24%" r="48%">
            <stop offset="0%" stopColor="#f0c259" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#f0c259" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ck-mint" cx="16%" cy="88%" r="54%">
            <stop offset="0%" stopColor="#9ecfc0" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#9ecfc0" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="360" height="220" fill="#18261f" />
        <rect width="360" height="220" fill="url(#ck-sun)" />
        <rect width="360" height="220" fill="url(#ck-mint)" />
        <circle cx="288" cy="48" r="34" fill="#f0c259" opacity="0.92" />
        <circle cx="288" cy="48" r="52" fill="none" stroke="#fffaf0" strokeOpacity="0.18" strokeWidth="1.5" />
        <path
          d="M28 192 C 74 148, 128 176, 174 134 S 276 116, 336 154 L 360 220 L 0 220 Z"
          fill="#24382f"
          opacity="0.72"
        />
        <rect
          x="18"
          y="18"
          width="324"
          height="184"
          rx="18"
          fill="none"
          stroke="#fffaf0"
          strokeOpacity="0.18"
          strokeDasharray="4 6"
        />
        <path
          d="M52 46c.9 6 3.9 9 9.9 9.9-6 .9-9 3.9-9.9 9.9-.9-6-3.9-9-9.9-9.9 6-.9 9-3.9 9.9-9.9Z"
          fill="#f8e4af"
        />
        <circle cx="78" cy="70" r="2.6" fill="#e8795c" />
      </svg>
      <div className="relative z-10 flex h-full flex-col justify-between p-4 text-left">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#fffaf0]/25 bg-[#18261f]/55 px-2.5 py-1 font-mono text-[11px] tracking-[0.12em] text-[#f8e4af] uppercase backdrop-blur-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-[#e8795c]" />
          Visual slot
        </span>
        <div className="max-w-[88%]">
          <p className="font-editorial text-2xl leading-[1.02] tracking-[-0.02em] text-[#fffaf0] drop-shadow-sm">
            {displayHeadline
              ? displayHeadline.slice(0, 62)
              : businessName || 'Your story goes here'}
          </p>
          <p className="mt-1.5 text-xs font-medium text-[#d8ece3]/90">
            Generate your AI poster below to preview it live here
          </p>
        </div>
      </div>
    </div>
  )
}

function InstagramPreview({ text, businessName, posterUrl = '', headline = '' }) {
  return (
    <div className="ui-social-frame ui-social-instagram">
      <div className="flex items-center justify-between gap-3 border-b border-ink/8 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1f5145] via-[#2e6d5d] to-[#9ecfc0] text-xs font-bold tracking-wide text-white shadow-sm ring-2 ring-[#f0c259]/55">
            {initials(businessName)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-ink">
              {businessName || 'Your business'}
            </p>
            <p className="text-xs font-medium text-ink-soft">Sponsored preview</p>
          </div>
        </div>
        <span className="text-ink-soft/60" aria-hidden="true">•••</span>
      </div>
      {posterUrl ? (
        <div className="relative overflow-hidden border-b border-ink/8 bg-[#f3eadb]">
          <img
            src={posterUrl}
            alt={`Poster preview for ${businessName || 'your business'}`}
            className="block aspect-square max-h-[240px] w-full object-cover"
          />
        </div>
      ) : (
        <EditorialPosterPlaceholder
          businessName={businessName}
          headline={headline}
        />
      )}
      <div className="px-4 py-3.5">
        <div className="mb-2.5 flex items-center justify-between text-ink/75" aria-hidden="true">
          <div className="flex items-center gap-3.5">
            <svg viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px]">
              <path d="M12 20s-7.5-4.6-9.5-9A5.4 5.4 0 0 1 12 6.8 5.4 5.4 0 0 1 21.5 11c-2 4.4-9.5 9-9.5 9Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
            </svg>
            <svg viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px]">
              <path d="M20 11.5a7.5 7.5 0 0 1-11.2 6.5L4 19.5l1.2-4.2A7.5 7.5 0 1 1 20 11.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
            </svg>
            <svg viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px]">
              <path d="M21 4 3 11l7 2.5L13 21l8-17Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
            </svg>
          </div>
          <svg viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px]">
            <path d="M6 4h12v16l-6-4-6 4V4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          </svg>
        </div>
        <p className="whitespace-pre-wrap break-words text-[14.5px] leading-[1.6] text-ink">
          <span className="mr-1.5 font-bold">{businessName || 'Your business'}</span>
          {text}
        </p>
      </div>
    </div>
  )
}

function WhatsAppPreview({ text, businessName }) {
  return (
    <div className="ui-social-frame ui-social-whatsapp">
      <div className="flex items-center gap-3 bg-[#075e54] px-4 py-3 text-white">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20 text-sm font-bold">
          {initials(businessName)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">
            {businessName || 'Your business'}
          </p>
          <p className="text-sm text-white/75">WhatsApp broadcast preview</p>
        </div>
      </div>
      <div className="ui-chat-paper px-4 py-5">
        <div className="ml-auto max-w-[92%] rounded-2xl rounded-tr-sm bg-[#dcf8c6] px-3.5 py-3 shadow-sm">
          <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-ink">
            {text}
          </p>
          <p className="mt-1.5 text-right text-sm text-ink-soft/80">
            Ready to send
          </p>
        </div>
      </div>
    </div>
  )
}

function VideoScriptPreview({ text }) {
  const lines = String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const beats = lines.length ? lines : [text]
  return (
    <div className="ui-social-frame ui-social-video">
      <div className="ui-storyboard-strip">
        {beats.slice(0, 4).map((beat, index) => (
          <div key={index} className="ui-storyboard-frame">
            <span className="ui-storyboard-number">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className="ui-storyboard-play" aria-hidden="true">
              ▶
            </span>
            <p>{beat}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

function VoiceoverPreview({ text, languageLabel, voiceoverSupported }) {
  return (
    <div className="ui-social-frame ui-social-voiceover">
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mint text-ink">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="h-5 w-5"
          >
            <path
              d="M12 15.5a3.5 3.5 0 0 0 3.5-3.5V6a3.5 3.5 0 1 0-7 0v6a3.5 3.5 0 0 0 3.5 3.5Z"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <path
              d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">
            Spoken voiceover preview
          </p>
          <p className="text-sm text-ink-soft">
            {languageLabel || 'Ad language'} ·{' '}
            {voiceoverSupported
              ? 'Sarvam Bulbul voice'
              : 'Generated voiceover not available yet'}
          </p>
        </div>
      </div>
      <Waveform />
      <p className="border-t border-ink/10 px-4 py-4 text-[15px] leading-8 break-words whitespace-pre-wrap text-ink">
        {text}
      </p>
    </div>
  )
}

function PiecePreview({
  piece,
  text,
  businessName,
  languageLabel,
  voiceoverSupported,
  posterUrl,
  headline,
}) {
  if (piece.key === 'instagramCaption') {
    return (
      <InstagramPreview
        text={text}
        businessName={businessName}
        posterUrl={posterUrl}
        headline={headline}
      />
    )
  }
  if (piece.key === 'whatsappMessage') {
    return <WhatsAppPreview text={text} businessName={businessName} />
  }
  if (piece.key === 'videoScript') {
    return <VideoScriptPreview text={text} />
  }
  return (
    <VoiceoverPreview
      text={text}
      languageLabel={languageLabel}
      voiceoverSupported={voiceoverSupported}
    />
  )
}

/**
 * Tabbed Creative Kit for a finished ad. Pass editable + onChange to use the
 * same polished previews as an editor; the active textarea keeps its stable
 * `ad-edit-<key>` id.
 */
function CreativeKit({
  content,
  draft,
  editable = false,
  onChange,
  disabled = false,
  businessName = '',
  languageLabel = '',
  voiceoverSupported = true,
  posterUrl = '',
  headline = '',
}) {
  const baseId = useId()
  const [active, setActive] = useState(PIECES[0].key)
  const [copied, setCopied] = useState('')
  const timerRef = useRef(null)
  const source = draft || content || {}
  const activePiece = PIECES.find((piece) => piece.key === active) || PIECES[0]
  const activeText = String(source[activePiece.key] ?? '')

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current)
    },
    [],
  )

  function selectPiece(key, focus = false) {
    setActive(key)
    setCopied('')
    if (focus) {
      window.setTimeout(() => {
        document.getElementById(`ad-edit-${key}`)?.focus()
      }, 0)
    }
  }

  function handleTabKeyDown(event, index) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    let nextIndex = index
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % PIECES.length
    if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + PIECES.length) % PIECES.length
    }
    if (event.key === 'Home') nextIndex = 0
    if (event.key === 'End') nextIndex = PIECES.length - 1
    selectPiece(PIECES[nextIndex].key, true)
  }

  async function handleCopy() {
    const ok = await copyTextToClipboard(activeText)
    if (!ok) {
      setCopied('copy-failed')
      return
    }
    setCopied(active)
    if (timerRef.current) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => setCopied(''), 2200)
  }

  const pieceCount = activeText.length
  const overLimit = pieceCount > AD_LIMITS.contentPiece

  return (
    <div className="ui-creative-kit">
      <div
        role="tablist"
        aria-label="Ad pieces"
        className="ui-kit-tabs"
        onKeyDown={(event) => {
          const index = PIECES.findIndex((piece) => piece.key === active)
          handleTabKeyDown(event, index)
        }}
      >
        {PIECES.map((piece) => {
          const selected = piece.key === active
          return (
            <button
              key={piece.key}
              id={`${baseId}-tab-${piece.key}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${piece.key}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => selectPiece(piece.key)}
              className={`ui-kit-tab ${selected ? 'is-active' : ''}`}
            >
              <span>{piece.tab}</span>
              <span className="ui-kit-tab-count">
                {String(source[piece.key] ?? '').length}
              </span>
            </button>
          )
        })}
      </div>

      {PIECES.map((piece) => {
        const selected = piece.key === active
        const text = String(source[piece.key] ?? '')
        return (
          <section
            key={piece.key}
            id={`${baseId}-panel-${piece.key}`}
            role="tabpanel"
            aria-labelledby={`${baseId}-tab-${piece.key}`}
            hidden={!selected}
            className="ui-kit-panel"
          >
            <div className="ui-kit-panel-head">
              <div>
                <p className="ui-kicker">{piece.kicker}</p>
                <h2 className="mt-1 font-editorial text-2xl leading-none tracking-[-0.02em] text-ink">
                  {piece.title}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`ui-kit-count ${text.length > AD_LIMITS.contentPiece ? 'is-over' : ''}`}
                >
                  {text.length}/{AD_LIMITS.contentPiece} characters
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="ui-kit-copy"
                >
                  {copied === piece.key ? 'Copied' : 'Copy text'}
                </button>
              </div>
            </div>

            <div className="ui-kit-preview-layout">
              <PiecePreview
                piece={piece}
                text={text}
                businessName={businessName}
                languageLabel={languageLabel}
                voiceoverSupported={voiceoverSupported}
                posterUrl={posterUrl}
                headline={headline}
              />
              {editable ? (
                <div className="ui-kit-editor">
                  <label
                    htmlFor={`ad-edit-${piece.key}`}
                    className="text-sm font-bold text-ink"
                  >
                    Edit {piece.title.toLowerCase()}
                  </label>
                  <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                    {piece.key === 'voiceoverScript' && !voiceoverSupported
                      ? 'Spoken copy for reference. Generated voiceover audio is not available for this language yet; ad text and recorded voice input still work.'
                      : piece.hint}
                  </p>
                  <textarea
                    id={`ad-edit-${piece.key}`}
                    name={piece.key}
                    value={text}
                    onChange={(event) => onChange?.(piece.key, event.target.value)}
                    maxLength={AD_LIMITS.contentPiece}
                    rows={piece.rows}
                    disabled={disabled}
                    className="ui-input mt-3 min-h-[240px] w-full resize-y rounded-2xl border border-ink/15 bg-white px-4 py-3.5 text-[15px] leading-[1.65] text-ink shadow-sm focus:border-cobalt focus:outline-none focus:ring-2 focus:ring-cobalt/15"
                  />
                </div>
              ) : null}
            </div>

            {copied === 'copy-failed' && selected ? (
              <p className="mt-2 text-sm font-medium text-red-700" role="alert">
                Copy is not available in this browser. Select the text above to
                copy it manually.
              </p>
            ) : null}
            {overLimit && selected ? (
              <p className="mt-2 text-sm font-medium text-red-700" role="alert">
                This piece is longer than the recommended limit.
              </p>
            ) : null}
          </section>
        )
      })}
    </div>
  )
}

export default CreativeKit
