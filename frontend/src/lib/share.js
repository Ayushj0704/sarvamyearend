/**
 * Browser download and Web Share helpers.
 * Uses the Web Share API with files where supported, and falls back to a
 * normal browser download everywhere else.
 */

export function downloadBlob(
  blob,
  filename,
  {
    documentImpl = globalThis.document,
    urlImpl = globalThis.URL,
    setTimeoutImpl = globalThis.setTimeout,
  } = {},
) {
  if (!blob || typeof documentImpl?.createElement !== 'function') {
    return false
  }
  if (typeof urlImpl?.createObjectURL !== 'function') return false

  let url = ''
  try {
    url = urlImpl.createObjectURL(blob)
    const link = documentImpl.createElement('a')
    link.href = url
    link.download = filename || 'autoad-download'
    link.rel = 'noopener'
    link.style.display = 'none'
    documentImpl.body?.appendChild(link)
    link.click()
    link.remove?.()
    return true
  } catch {
    return false
  } finally {
    if (url) {
      const revoke = () => {
        try {
          urlImpl.revokeObjectURL?.(url)
        } catch {
          // The temporary URL is already gone.
        }
      }
      if (typeof setTimeoutImpl === 'function') {
        setTimeoutImpl(revoke, 1000)
      } else {
        revoke()
      }
    }
  }
}

export function canShareFile(file, navigatorImpl = globalThis.navigator) {
  if (!file) return false
  if (typeof navigatorImpl?.share !== 'function') return false
  if (typeof navigatorImpl?.canShare !== 'function') return false
  try {
    return Boolean(navigatorImpl.canShare({ files: [file] }))
  } catch {
    return false
  }
}

export async function copyTextToClipboard(
  text,
  { navigatorImpl = globalThis.navigator, documentImpl = globalThis.document } = {},
) {
  const value = typeof text === 'string' ? text : String(text ?? '')
  if (!value) return false

  try {
    if (typeof navigatorImpl?.clipboard?.writeText === 'function') {
      await navigatorImpl.clipboard.writeText(value)
      return true
    }
  } catch {
    // Permission can be denied. Fall through to the older copy command.
  }

  try {
    if (typeof documentImpl?.createElement !== 'function') return false
    const area = documentImpl.createElement('textarea')
    area.value = value
    area.setAttribute?.('readonly', '')
    if (area.style) {
      area.style.position = 'fixed'
      area.style.opacity = '0'
      area.style.pointerEvents = 'none'
    }
    documentImpl.body?.appendChild(area)
    area.select?.()
    const copied =
      typeof documentImpl.execCommand === 'function'
        ? documentImpl.execCommand('copy')
        : false
    area.remove?.()
    return Boolean(copied)
  } catch {
    return false
  }
}

export async function shareOrDownload(
  blob,
  { filename, title = '', text = '' } = {},
  {
    navigatorImpl = globalThis.navigator,
    FileImpl = globalThis.File,
    downloadImpl = downloadBlob,
  } = {},
) {
  if (!blob) {
    return { status: 'error', message: 'There is nothing to share yet.' }
  }

  const safeFilename = filename || 'autoad-share'
  let file = null
  if (typeof FileImpl === 'function') {
    try {
      file = new FileImpl([blob], safeFilename, {
        type: blob.type || 'application/octet-stream',
      })
    } catch {
      file = null
    }
  }

  if (file && canShareFile(file, navigatorImpl)) {
    try {
      const payload = { files: [file], title }
      if (text) payload.text = text
      await navigatorImpl.share(payload)
      return { status: 'shared' }
    } catch (error) {
      if (error?.name === 'AbortError') {
        return { status: 'cancelled' }
      }
      // Any other share failure falls through to a normal download.
    }
  }

  const downloaded = downloadImpl(blob, safeFilename)
  if (!downloaded) {
    return {
      status: 'error',
      message:
        'Sharing and downloading are not supported in this browser. Try opening AutoAd in a newer browser.',
    }
  }
  return {
    status: 'downloaded',
    message:
      'Sharing is not available here, so the file was downloaded instead.',
  }
}
