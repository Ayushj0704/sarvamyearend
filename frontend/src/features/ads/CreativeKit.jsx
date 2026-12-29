import { useEffect, useId, useRef, useState } from 'react'
import { copyTextToClipboard } from '../../lib/share.js'
import { AD_LIMITS } from '../projects/model.js'

const PIECES = [
  {
    key: 'instagramCaption',
    tab: 'Instagram',
    title: 'Instagram caption',
    kicker: 'Social post preview',
    rows: 6,
    hint: 'Caption preview as followers see it. Edit freely, then save.',
  },
  {
    key: 'whatsappMessage',
    tab: 'WhatsApp',
    title: 'WhatsApp message',
    kicker: 'Chat message preview',
    rows: 5,
    hint: 'Short message ready to send to customers or groups.',
  },
  {
    key: 'videoScript',
    tab: 'Video script',
    title: 'Video script',
    kicker: 'Scene by scene',
    rows: 8,
    hint: 'Beat-by-beat plan for your beta vertical video.',
  },
  {
    key: 'voiceoverScript',
    tab: 'Voiceover',
    title: 'Voiceover script',
    kicker: 'Spoken read',
    rows: 6,
    hint: 'Plain spoken copy for Sarvam Bulbul audio.',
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

function InstagramPreview({ text, businessName }) {
  return (
    <div className="ui-social-frame ui-social-instagram">
      <div className="flex items-center gap-3 border-b border-ink/10 px-4 py-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cobalt to-mint text-sm font-bold text-white">
          {initials(businessName)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">
            {businessName || 'Your business'}
          </p>
          <p className="text-sm text-ink-soft">Sponsored post</p>
        </div>
      </div>
      <div className="ui-social-photo-strip" aria-hidden="true">
        <span>Your AI poster or beta video lives here</span>
      </div>
      <div className="px-4 py-3">
        <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-ink">
          {text}
        </p>
        <p className="mt-3 text-sm font-medium tracking-wide text-ink-soft">
          Like · Comment · Share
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
}) {
  if (piece.key === 'instagramCaption') {
    return <InstagramPreview text={text} businessName={businessName} />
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
              />
              {editable ? (
                <div className="ui-kit-editor">
                  <label
                    htmlFor={`ad-edit-${piece.key}`}
                    className="text-sm font-semibold text-ink"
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
                    className="ui-input mt-3 w-full resize-y rounded-xl border border-ink/15 bg-white px-3.5 py-3 text-base text-ink shadow-sm focus:border-cobalt focus:outline-none focus:ring-2 focus:ring-cobalt/15"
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
