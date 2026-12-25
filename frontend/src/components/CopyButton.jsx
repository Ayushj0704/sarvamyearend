import { useEffect, useRef, useState } from 'react'
import { AlertIcon, CheckIcon, CopyIcon } from './Icons.jsx'

async function copyToClipboard(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through to the legacy path below.
  }
  try {
    const helper = document.createElement('textarea')
    helper.value = text
    helper.setAttribute('readonly', '')
    helper.style.position = 'fixed'
    helper.style.top = '-9999px'
    helper.style.opacity = '0'
    document.body.appendChild(helper)
    helper.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(helper)
    return ok
  } catch {
    return false
  }
}

export default function CopyButton({ text, label, tone = 'light' }) {
  const [status, setStatus] = useState('idle')
  const resetTimerRef = useRef(null)

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current)
    }
  }, [])

  async function handleCopy() {
    if (!text || !text.trim()) return
    const ok = await copyToClipboard(text)
    setStatus(ok ? 'copied' : 'error')
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current)
    resetTimerRef.current = setTimeout(() => setStatus('idle'), 2000)
  }

  const isDark = tone === 'dark'
  const base =
    'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-40'

  let stateClasses = isDark
    ? 'border-white/15 bg-white/5 text-cream/80 hover:border-white/30 hover:bg-white/10 hover:text-cream focus-visible:ring-white/20'
    : 'border-ink/10 bg-white/80 text-ink/65 hover:border-ink/25 hover:bg-white hover:text-ink focus-visible:ring-ink/10'
  if (status === 'copied') {
    stateClasses = isDark
      ? 'border-[#76D99A]/40 bg-[#1FA855]/20 text-[#A7EDBE] focus-visible:ring-white/20'
      : 'border-[#1FA855]/35 bg-[#EAF7EE] text-[#0B6B3A] focus-visible:ring-[#1FA855]/20'
  } else if (status === 'error') {
    stateClasses = isDark
      ? 'border-[#FFB4A8]/40 bg-[#FF6B5E]/15 text-[#FFC9C1] focus-visible:ring-white/20'
      : 'border-[#E7A7A0] bg-[#FFF3F1] text-[#8F1D16] focus-visible:ring-[#8F1D16]/15'
  }

  const visibleText =
    status === 'copied' ? 'Copied!' : status === 'error' ? 'Copy failed' : 'Copy'

  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={!text || !text.trim()}
      title={`Copy ${label}`}
      className={`${base} ${stateClasses}`}
    >
      {status === 'copied' ? (
        <CheckIcon className="h-3.5 w-3.5" />
      ) : status === 'error' ? (
        <AlertIcon className="h-3.5 w-3.5" />
      ) : (
        <CopyIcon className="h-3.5 w-3.5" />
      )}
      <span>{visibleText}</span>
      <span className="sr-only"> {label}</span>
    </button>
  )
}
