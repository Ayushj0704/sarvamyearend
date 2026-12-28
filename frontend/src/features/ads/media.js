/**
 * Browser-side image ad templates and video overlay drawing.
 * Image ads are drawn on a 1080x1080 canvas; video overlays are transparent
 * 720x1280 PNGs that the backend composites with FFmpeg.
 */

export const MAX_PHOTO_FILE_BYTES = 8 * 1024 * 1024
export const MAX_PHOTO_SIDE = 1600
export const MAX_UPLOAD_PHOTO_BYTES = 2.5 * 1024 * 1024
export const ACCEPTED_PHOTO_TYPES = Object.freeze([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
])
export const IMAGE_AD_WIDTH = 1080
export const IMAGE_AD_HEIGHT = 1080
export const VIDEO_AD_WIDTH = 720
export const VIDEO_AD_HEIGHT = 1280

export const IMAGE_AD_TEMPLATES = Object.freeze([
  {
    id: 'poster',
    name: 'Bold poster',
    description: 'Full-bleed photo with big type and a deep navy caption band.',
  },
  {
    id: 'frame',
    name: 'Warm frame',
    description: 'Soft paper, a rounded photo card and friendly type.',
  },
  {
    id: 'split',
    name: 'Colour split',
    description: 'Deep cobalt type panel beside a tall product photo.',
  },
])

const SCRIPT_FONTS = {
  en: '"Noto Sans", sans-serif',
  hi: '"Noto Sans Devanagari", "Noto Sans", sans-serif',
  mr: '"Noto Sans Devanagari", "Noto Sans", sans-serif',
  bn: '"Noto Sans Bengali", "Noto Sans", sans-serif',
  gu: '"Noto Sans Gujarati", "Noto Sans", sans-serif',
  kn: '"Noto Sans Kannada", "Noto Sans", sans-serif',
  ml: '"Noto Sans Malayalam", "Noto Sans", sans-serif',
  od: '"Noto Sans Oriya", "Noto Sans", sans-serif',
  pa: '"Noto Sans Gurmukhi", "Noto Sans", sans-serif',
  ta: '"Noto Sans Tamil", "Noto Sans", sans-serif',
  te: '"Noto Sans Telugu", "Noto Sans", sans-serif',
}

export function getCanvasFontFamily(language) {
  return SCRIPT_FONTS[language] || SCRIPT_FONTS.en
}

export function validatePhotoFile(file) {
  if (!file || typeof file.size !== 'number') {
    return 'Choose a product photo first.'
  }
  if (file.size === 0) {
    return 'That photo file is empty. Choose another image.'
  }
  if (file.size > MAX_PHOTO_FILE_BYTES) {
    return 'Photo is too large. Choose a JPG, PNG or WebP under 8 MB.'
  }
  const type = String(file.type || '').toLowerCase()
  if (type && !ACCEPTED_PHOTO_TYPES.includes(type)) {
    return 'Choose a JPG, PNG or WebP photo.'
  }
  return ''
}

export function calculateScaledDimensions(
  width,
  height,
  maxSide = MAX_PHOTO_SIDE,
) {
  const safeWidth = Number(width)
  const safeHeight = Number(height)
  const safeMaxSide = Number(maxSide)
  if (
    !Number.isFinite(safeWidth) ||
    !Number.isFinite(safeHeight) ||
    safeWidth <= 0 ||
    safeHeight <= 0 ||
    !Number.isFinite(safeMaxSide) ||
    safeMaxSide <= 0
  ) {
    return { width: 0, height: 0 }
  }
  const longest = Math.max(safeWidth, safeHeight)
  const scale = Math.min(1, safeMaxSide / longest)
  return {
    width: Math.max(1, Math.round(safeWidth * scale)),
    height: Math.max(1, Math.round(safeHeight * scale)),
  }
}

export function optimizedPhotoFilename(name) {
  const base = String(name || '')
    .replace(/\.[^.]+$/, '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
  return `${base || 'product-photo'}.jpg`
}

function buildUploadFile(blob, filename, FileImpl) {
  let uploadFile = null
  if (typeof FileImpl === 'function') {
    try {
      uploadFile = new FileImpl([blob], filename, {
        type: 'image/jpeg',
        lastModified: Date.now(),
      })
    } catch {
      uploadFile = null
    }
  }
  if (!uploadFile) {
    uploadFile = blob
    try {
      uploadFile.name = filename
    } catch {
      // The FormData request falls back to a safe filename.
    }
  }
  return uploadFile
}

/**
 * Resize and JPEG-compress large photos in the browser before video upload.
 * This keeps requests below hosting request body limits while preserving
 * enough resolution for 1080 square image ads and 720x1280 video ads.
 */
export async function optimizePhotoForUpload(
  file,
  image,
  {
    maxSide = MAX_PHOTO_SIDE,
    maxBytes = MAX_UPLOAD_PHOTO_BYTES,
    documentImpl = globalThis.document,
    FileImpl = globalThis.File,
  } = {},
) {
  const srcWidth = Number(image?.naturalWidth || image?.width || 0)
  const srcHeight = Number(image?.naturalHeight || image?.height || 0)
  const fallback = {
    file,
    blob: file,
    optimized: false,
    width: srcWidth,
    height: srcHeight,
  }
  if (!file || !srcWidth || !srcHeight) return fallback
  if (
    Math.max(srcWidth, srcHeight) <= maxSide &&
    typeof file.size === 'number' &&
    file.size <= maxBytes
  ) {
    return fallback
  }
  if (typeof documentImpl?.createElement !== 'function') {
    return fallback
  }

  const canvas = documentImpl.createElement('canvas')
  if (!canvas || typeof canvas.getContext !== 'function') return fallback
  const ctx = canvas.getContext('2d')
  if (!ctx) return fallback

  const targetSides = [
    maxSide,
    Math.min(maxSide, 1280),
    Math.min(maxSide, 1080),
  ]
  const qualities = [0.86, 0.76, 0.66, 0.56, 0.46]
  let best = null

  try {
    for (const side of targetSides) {
      const dimensions = calculateScaledDimensions(srcWidth, srcHeight, side)
      if (!dimensions.width || !dimensions.height) continue
      canvas.width = dimensions.width
      canvas.height = dimensions.height
      ctx.fillStyle = '#f2f7f9'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)

      for (const quality of qualities) {
        let blob = null
        try {
          blob = await canvasToBlob(canvas, 'image/jpeg', quality)
        } catch {
          blob = null
        }
        if (!blob || blob.size === 0) continue
        if (!best || blob.size < best.blob.size) {
          best = { blob, width: dimensions.width, height: dimensions.height }
        }
        if (blob.size <= maxBytes) {
          const uploadFile = buildUploadFile(
            blob,
            optimizedPhotoFilename(file.name),
            FileImpl,
          )
          return {
            file: uploadFile,
            blob,
            optimized: true,
            width: dimensions.width,
            height: dimensions.height,
          }
        }
      }
    }
  } catch {
    return fallback
  }

  if (!best) return fallback
  const uploadFile = buildUploadFile(
    best.blob,
    optimizedPhotoFilename(file.name),
    FileImpl,
  )
  return {
    file: uploadFile,
    blob: best.blob,
    optimized: true,
    width: best.width,
    height: best.height,
  }
}

function wrapAllLines(text, maxWidth, measureText) {
  const clean = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!clean) return []
  const words = clean.split(' ')
  const lines = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (measureText(candidate) <= maxWidth) {
      current = candidate
      continue
    }
    if (current) {
      lines.push(current)
      current = ''
    }
    if (measureText(word) <= maxWidth) {
      current = word
      continue
    }
    // Break a single very long word (for example a long hashtag or URL).
    let chunk = ''
    for (const character of word) {
      if (chunk && measureText(chunk + character) > maxWidth) {
        lines.push(chunk)
        chunk = character
      } else {
        chunk += character
      }
    }
    current = chunk
  }
  if (current) lines.push(current)
  return lines
}

export function wrapTextLines(text, maxWidth, measureText, maxLines = 3) {
  const clean = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!clean) return []
  const safeMaxLines = Math.max(1, maxLines)
  const allLines = wrapAllLines(clean, maxWidth, measureText)
  if (allLines.length <= safeMaxLines) return allLines

  const lines = allLines.slice(0, safeMaxLines)
  let last = lines[lines.length - 1]
  while (last.length > 1 && measureText(`${last}…`) > maxWidth) {
    last = last.slice(0, -1).trimEnd()
  }
  lines[lines.length - 1] = `${last}…`
  return lines
}

export function imageAdFilename(ad, templateId) {
  return `autoad-image-${slugify(ad?.occasion)}-${templateId || 'poster'}.png`
}

export function videoAdFilename(ad) {
  return `autoad-video-${slugify(ad?.occasion)}.mp4`
}

function slugify(value) {
  const slug = String(value || '')
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return slug || 'ad'
}

export function canvasToBlob(canvas, mimeType = 'image/png', quality) {
  return new Promise((resolve, reject) => {
    if (!canvas || typeof canvas.toBlob !== 'function') {
      reject(new Error('Canvas export is not supported in this browser.'))
      return
    }
    canvas.toBlob(
      (blob) => {
        if (blob && blob.size > 0) resolve(blob)
        else reject(new Error('Could not prepare the file to download.'))
      },
      mimeType,
      quality,
    )
  })
}

export async function waitForFonts() {
  if (globalThis.document?.fonts?.ready) {
    try {
      await globalThis.document.fonts.ready
    } catch {
      // A font loading failure should never stop the ad from rendering.
    }
  }
}

export const CREATIVE_PALETTES = Object.freeze({
  cobalt: { accent: '#5ed8c8', deep: '#0a2f6e', ink: '#0a1b33', paper: '#f2f7f9' },
  mint: { accent: '#0647a5', deep: '#0e4c45', ink: '#072c28', paper: '#f2f7f9' },
  amber: { accent: '#f0a23b', deep: '#43220d', ink: '#2b1608', paper: '#fff7ea' },
  rose: { accent: '#f29ab0', deep: '#5b1b33', ink: '#37101f', paper: '#fff5f7' },
  forest: { accent: '#c5df61', deep: '#173d2a', ink: '#0c2819', paper: '#f4f8ee' },
})

function paletteFor(ad) {
  const name = ad?.creativeDirection?.palette
  return CREATIVE_PALETTES[name] || CREATIVE_PALETTES.cobalt
}

function pickAdText(ad) {
  const content = ad?.content ?? {}
  const direction = ad?.creativeDirection ?? null
  const ideaTitle = String(ad?.idea?.title || '').trim()
  const occasion = String(ad?.occasion || '').trim()
  const caption = String(
    content.instagramCaption ||
      content.whatsappMessage ||
      content.videoScript ||
      '',
  )
    .replace(/\s+/g, ' ')
    .trim()
  const captionWithoutTags = caption
    .replace(/(^|\s)#[^\s#]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const headline = String(
    direction?.headline || ideaTitle || captionWithoutTags || occasion,
  ).trim()
  let body = String(
    direction?.subheadline || captionWithoutTags || caption || occasion,
  ).trim()
  if (direction?.headline && body === direction.headline.trim()) body = ''
  return {
    occasion,
    headline,
    body,
    cta: String(direction?.cta || '').trim(),
  }
}

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + width, y, x + width, y + height, r)
  ctx.arcTo(x + width, y + height, x, y + height, r)
  ctx.arcTo(x, y + height, x, y, r)
  ctx.arcTo(x, y, x + width, y, r)
  ctx.closePath()
}

function drawCoverImage(ctx, image, x, y, width, height, radius = 0) {
  const imageWidth = image.naturalWidth || image.width || 1
  const imageHeight = image.naturalHeight || image.height || 1
  const scale = Math.max(width / imageWidth, height / imageHeight)
  const drawWidth = imageWidth * scale
  const drawHeight = imageHeight * scale
  const offsetX = x + (width - drawWidth) / 2
  const offsetY = y + (height - drawHeight) / 2

  ctx.save()
  if (radius > 0) {
    roundedRect(ctx, x, y, width, height, radius)
    ctx.clip()
  } else {
    ctx.beginPath()
    ctx.rect(x, y, width, height)
    ctx.clip()
  }
  ctx.drawImage(image, offsetX, offsetY, drawWidth, drawHeight)
  ctx.restore()
}

function fitTextBlock(
  ctx,
  text,
  {
    maxWidth,
    maxLines,
    maxSize,
    minSize,
    weight = 700,
    fontFamily,
    lineHeight = 1.16,
  },
) {
  const clean = String(text || '').trim()
  if (!clean) return { fontSize: minSize, lines: [], lineHeight }
  let size = maxSize
  let chosenLines = null
  while (size >= minSize) {
    ctx.font = `${weight} ${size}px ${fontFamily}`
    const allLines = wrapAllLines(clean, maxWidth, (value) => ctx.measureText(value).width)
    if (allLines.length <= maxLines) {
      chosenLines = allLines
      break
    }
    size -= 2
  }
  if (!chosenLines) {
    size = minSize
    ctx.font = `${weight} ${size}px ${fontFamily}`
    chosenLines = wrapTextLines(clean, maxWidth, (value) => ctx.measureText(value).width, maxLines)
  }
  return { fontSize: size, lines: chosenLines, lineHeight }
}

function drawLines(ctx, lines, x, y, fontSize, lineHeight, color, align = 'left') {
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'top'
  ctx.font = `${ctx.fontWeight || 400} ${fontSize}px ${ctx.fontFamily || SCRIPT_FONTS.en}`
  const step = fontSize * lineHeight
  lines.forEach((line, index) => {
    ctx.fillText(line, x, y + index * step)
  })
}

function drawPill(
  ctx,
  text,
  x,
  y,
  {
    fontFamily,
    fontSize = 26,
    weight = 600,
    bg = 'rgba(10, 27, 51, 0.82)',
    color = '#f2f7f9',
    paddingX = 22,
    paddingY = 13,
    maxWidth = 700,
    align = 'left',
  } = {},
) {
  const clean = String(text || '').trim()
  if (!clean) return { width: 0, height: 0 }
  let size = fontSize
  ctx.font = `${weight} ${size}px ${fontFamily}`
  let lines = wrapTextLines(clean, maxWidth, (v) => ctx.measureText(v).width, 2)
  let width = 0
  while (size > 18 && lines.some((line) => ctx.measureText(line).width > maxWidth)) {
    size -= 2
    ctx.font = `${weight} ${size}px ${fontFamily}`
    lines = wrapTextLines(clean, maxWidth, (v) => ctx.measureText(v).width, 2)
  }
  lines.forEach((line) => {
    width = Math.max(width, ctx.measureText(line).width)
  })
  const lineStep = size * 1.25
  const boxWidth = width + paddingX * 2
  const boxHeight = lineStep * lines.length + paddingY * 2
  const boxX = align === 'right' ? x - boxWidth : x
  ctx.save()
  ctx.fillStyle = bg
  roundedRect(ctx, boxX, y, boxWidth, boxHeight, 18)
  ctx.fill()
  ctx.fillStyle = color
  ctx.font = `${weight} ${size}px ${fontFamily}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  lines.forEach((line, index) => {
    ctx.fillText(line, boxX + paddingX, y + paddingY + index * lineStep)
  })
  ctx.restore()
  return { width: boxWidth, height: boxHeight }
}

export function drawImageAd(
  canvas,
  { templateId = 'poster', image, ad, profile, language = 'en' },
) {
  if (!canvas || !image) return
  canvas.width = IMAGE_AD_WIDTH
  canvas.height = IMAGE_AD_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  const fontFamily = getCanvasFontFamily(language)
  const businessName = String(profile?.businessName || '').trim()
  const { occasion, headline, body, cta } = pickAdText(ad)
  const palette = paletteFor(ad)

  if (templateId === 'frame') {
    drawFrameTemplate(ctx, image, {
      fontFamily,
      businessName,
      occasion,
      headline,
      body,
      cta,
      palette,
    })
    return
  }
  if (templateId === 'split') {
    drawSplitTemplate(ctx, image, {
      fontFamily,
      businessName,
      occasion,
      headline,
      body,
      cta,
      palette,
    })
    return
  }
  drawPosterTemplate(ctx, image, {
    fontFamily,
    businessName,
    occasion,
    headline,
    body,
    cta,
    palette,
  })
}

function drawPosterTemplate(
  ctx,
  image,
  { fontFamily, businessName, occasion, headline, body, cta, palette },
) {
  const { width, height } = ctx.canvas
  drawCoverImage(ctx, image, 0, 0, width, height)

  const shade = ctx.createLinearGradient(0, 220, 0, height)
  shade.addColorStop(0, 'rgba(5, 22, 47, 0)')
  shade.addColorStop(0.46, 'rgba(5, 22, 47, 0.5)')
  shade.addColorStop(1, 'rgba(5, 22, 47, 0.92)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, width, height)

  if (businessName) {
    drawPill(ctx, businessName, 64, 64, {
      fontFamily,
      fontSize: 28,
      weight: 700,
      maxWidth: 700,
      bg: 'rgba(242, 247, 249, 0.92)',
      color: '#0a1b33',
    })
  }
  if (occasion) {
    const occasionPill = drawPill(ctx, occasion, width - 64, 64, {
      fontFamily,
      fontSize: 25,
      weight: 600,
      maxWidth: 380,
      bg: palette.accent,
      color: palette.ink,
      align: 'right',
    })
    if (!occasionPill.width) {
      // Nothing to align when the occasion is empty.
    }
  }

  const textX = 78
  const textMaxWidth = width - textX * 2
  ctx.save()
  ctx.fillStyle = palette.accent
  roundedRect(ctx, textX, height - 566, 98, 12, 6)
  ctx.fill()
  ctx.restore()

  ctx.fontWeight = 800
  ctx.fontFamily = fontFamily
  const headlineBlock = fitTextBlock(ctx, headline, {
    maxWidth: textMaxWidth,
    maxLines: 3,
    maxSize: 108,
    minSize: 62,
    weight: 800,
    fontFamily,
    lineHeight: 1.12,
  })
  const headlineTop = height - 520
  drawLines(
    ctx,
    headlineBlock.lines,
    textX,
    headlineTop,
    headlineBlock.fontSize,
    1.12,
    '#f2f7f9',
  )

  const bodyTop =
    headlineTop +
    headlineBlock.lines.length * headlineBlock.fontSize * 1.12 +
    24
  if (bodyTop < height - 104) {
    ctx.fontWeight = 400
    ctx.fontFamily = fontFamily
    const bodyBlock = fitTextBlock(ctx, body, {
      maxWidth: textMaxWidth,
      maxLines: 2,
      maxSize: 32,
      minSize: 24,
      weight: 400,
      fontFamily,
      lineHeight: 1.32,
    })
    drawLines(
      ctx,
      bodyBlock.lines,
      textX,
      bodyTop,
      bodyBlock.fontSize,
      1.32,
      'rgba(242, 247, 249, 0.9)',
    )
  }
  if (cta) {
    drawPill(ctx, cta, textX, height - 108, {
      fontFamily,
      fontSize: 28,
      weight: 700,
      maxWidth: textMaxWidth - 40,
      bg: palette.accent,
      color: palette.ink,
      paddingX: 26,
      paddingY: 16,
    })
  }
}

function drawFrameTemplate(
  ctx,
  image,
  { fontFamily, businessName, occasion, headline, body, cta, palette },
) {
  const { width, height } = ctx.canvas
  ctx.fillStyle = palette.paper
  ctx.fillRect(0, 0, width, height)

  ctx.save()
  ctx.fillStyle = palette.accent
  ctx.beginPath()
  ctx.arc(width - 96, 104, 210, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#d9eef4'
  ctx.beginPath()
  ctx.arc(64, height - 40, 130, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  const margin = 68
  const topRowY = 66
  if (businessName) {
    ctx.fillStyle = '#0a1b33'
    ctx.font = `800 30px ${fontFamily}`
    ctx.textBaseline = 'top'
    ctx.textAlign = 'left'
    ctx.fillText(businessName, margin, topRowY)
  }
  if (occasion) {
    ctx.textAlign = 'right'
    ctx.font = `600 25px ${fontFamily}`
    ctx.fillStyle = '#41566f'
    ctx.fillText(occasion, width - margin, topRowY + 3)
  }

  const photoX = margin
  const photoY = 140
  const photoW = width - margin * 2
  const photoH = 520
  ctx.save()
  ctx.shadowColor = 'rgba(10, 27, 51, 0.16)'
  ctx.shadowBlur = 32
  ctx.shadowOffsetY = 18
  ctx.fillStyle = '#ffffff'
  roundedRect(ctx, photoX - 12, photoY - 12, photoW + 24, photoH + 24, 40)
  ctx.fill()
  ctx.restore()
  drawCoverImage(ctx, image, photoX, photoY, photoW, photoH, 30)

  ctx.save()
  ctx.translate(photoX + photoW - 74, photoY + 36)
  ctx.rotate(0.12)
  ctx.fillStyle = palette.deep
  ctx.fillRect(-48, -18, 96, 36)
  ctx.restore()

  const textX = margin + 8
  const textWidth = width - textX - margin - 8
  ctx.save()
  ctx.fillStyle = palette.deep
  roundedRect(ctx, textX, 708, 86, 10, 5)
  ctx.fill()
  ctx.restore()

  ctx.fontWeight = 800
  ctx.fontFamily = fontFamily
  const headlineBlock = fitTextBlock(ctx, headline, {
    maxWidth: textWidth,
    maxLines: 2,
    maxSize: 84,
    minSize: 52,
    weight: 800,
    fontFamily,
    lineHeight: 1.12,
  })
  const headlineTop = 740
  drawLines(ctx, headlineBlock.lines, textX, headlineTop, headlineBlock.fontSize, 1.12, '#0a1b33')

  const bodyTop = headlineTop + headlineBlock.lines.length * headlineBlock.fontSize * 1.12 + 18
  if (bodyTop < height - 78) {
    ctx.fontWeight = 400
    ctx.fontFamily = fontFamily
    const bodyBlock = fitTextBlock(ctx, body, {
      maxWidth: textWidth,
      maxLines: 2,
      maxSize: 29,
      minSize: 22,
      weight: 400,
      fontFamily,
      lineHeight: 1.3,
    })
    drawLines(ctx, bodyBlock.lines, textX, bodyTop, bodyBlock.fontSize, 1.3, '#41566f')
  }
  if (cta) {
    drawPill(ctx, cta, width - margin, height - 74, {
      fontFamily,
      fontSize: 25,
      weight: 700,
      maxWidth: textWidth - 30,
      bg: palette.deep,
      color: palette.paper,
      align: 'right',
      paddingX: 22,
      paddingY: 14,
    })
  }
}

function drawSplitTemplate(
  ctx,
  image,
  { fontFamily, businessName, occasion, headline, body, cta, palette },
) {
  const { width, height } = ctx.canvas
  ctx.fillStyle = palette.deep
  ctx.fillRect(0, 0, width, height)

  ctx.save()
  ctx.fillStyle = 'rgba(94, 216, 200, 0.14)'
  ctx.beginPath()
  ctx.arc(48, 980, 210, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  const splitX = 446
  drawCoverImage(ctx, image, splitX, 0, width - splitX, height)
  const photoShade = ctx.createLinearGradient(splitX, 0, width, 0)
  photoShade.addColorStop(0, 'rgba(5, 22, 47, 0.38)')
  photoShade.addColorStop(0.22, 'rgba(5, 22, 47, 0)')
  ctx.fillStyle = photoShade
  ctx.fillRect(splitX, 0, width - splitX, height)

  const textX = 64
  const panelW = 356
  if (businessName) {
    drawPill(ctx, businessName, textX, 64, {
      fontFamily,
      fontSize: 26,
      weight: 700,
      maxWidth: panelW - 20,
      bg: 'rgba(242, 247, 249, 0.94)',
      color: '#0a2f6e',
      paddingX: 18,
      paddingY: 11,
    })
  }
  if (occasion) {
    ctx.save()
    ctx.fillStyle = palette.accent
    roundedRect(ctx, textX, 162, Math.min(panelW, 330), 8, 4)
    ctx.fill()
    ctx.fillStyle = palette.accent
    ctx.font = `700 25px ${fontFamily}`
    ctx.textBaseline = 'top'
    ctx.textAlign = 'left'
    const occasionLines = wrapTextLines(
      occasion,
      panelW,
      (value) => ctx.measureText(value).width,
      2,
    )
    occasionLines.forEach((line, index) => {
      ctx.fillText(line, textX, 188 + index * 32)
    })
    ctx.restore()
  }

  ctx.fontWeight = 800
  ctx.fontFamily = fontFamily
  const headlineBlock = fitTextBlock(ctx, headline, {
    maxWidth: panelW,
    maxLines: 5,
    maxSize: 74,
    minSize: 44,
    weight: 800,
    fontFamily,
    lineHeight: 1.1,
  })
  const headlineTop = 286
  drawLines(ctx, headlineBlock.lines, textX, headlineTop, headlineBlock.fontSize, 1.1, '#f2f7f9')

  const bodyTop = headlineTop + headlineBlock.lines.length * headlineBlock.fontSize * 1.1 + 26
  if (bodyTop < height - 150) {
    ctx.fontWeight = 400
    ctx.fontFamily = fontFamily
    const bodyBlock = fitTextBlock(ctx, body, {
      maxWidth: panelW,
      maxLines: 4,
      maxSize: 28,
      minSize: 21,
      weight: 400,
      fontFamily,
      lineHeight: 1.32,
    })
    drawLines(ctx, bodyBlock.lines, textX, bodyTop, bodyBlock.fontSize, 1.32, 'rgba(242, 247, 249, 0.88)')
  }

  ctx.save()
  ctx.fillStyle = '#f2f7f9'
  ctx.beginPath()
  ctx.arc(width - 72, height - 72, 46, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = palette.accent
  ctx.beginPath()
  ctx.arc(width - 72, height - 72, 18, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  if (cta) {
    drawPill(ctx, cta, textX, height - 126, {
      fontFamily,
      fontSize: 24,
      weight: 700,
      maxWidth: panelW,
      bg: palette.accent,
      color: palette.ink,
      paddingX: 18,
      paddingY: 12,
    })
  }
}

export function drawVideoOverlay(
  canvas,
  { ad, profile, language = 'en', scene = null, sceneIndex = 0, sceneCount = 1 },
) {
  if (!canvas) return
  canvas.width = VIDEO_AD_WIDTH
  canvas.height = VIDEO_AD_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, canvas.width, canvas.height)

  const fontFamily = getCanvasFontFamily(language)
  const businessName = String(profile?.businessName || '').trim()
  const { occasion, headline, body, cta } = pickAdText(ad)
  const palette = paletteFor(ad)
  const { width, height } = ctx.canvas

  const topShade = ctx.createLinearGradient(0, 0, 0, 260)
  topShade.addColorStop(0, 'rgba(5, 22, 47, 0.62)')
  topShade.addColorStop(1, 'rgba(5, 22, 47, 0)')
  ctx.fillStyle = topShade
  ctx.fillRect(0, 0, width, 260)

  const bottomShade = ctx.createLinearGradient(0, height * 0.36, 0, height)
  bottomShade.addColorStop(0, 'rgba(5, 22, 47, 0)')
  bottomShade.addColorStop(0.42, 'rgba(5, 22, 47, 0.62)')
  bottomShade.addColorStop(1, 'rgba(5, 22, 47, 0.95)')
  ctx.fillStyle = bottomShade
  ctx.fillRect(0, height * 0.36, width, height * 0.64)

  if (scene) {
    // Scene cards: bold kicker, huge short line, accent CTA, progress dots.
    const textX = 48
    const textMaxWidth = width - textX * 2
    if (businessName) {
      drawPill(ctx, businessName, textX, 48, {
        fontFamily,
        fontSize: 26,
        weight: 700,
        maxWidth: 480,
        bg: 'rgba(242, 247, 249, 0.94)',
        color: '#0a1b33',
        paddingX: 18,
        paddingY: 11,
      })
    }
    drawPill(ctx, String(scene.kicker || String(sceneIndex + 1)).toUpperCase(), textX, height - 640, {
      fontFamily,
      fontSize: 26,
      weight: 800,
      maxWidth: 300,
      bg: palette.accent,
      color: palette.ink,
      paddingX: 20,
      paddingY: 11,
    })

    ctx.fontWeight = 800
    ctx.fontFamily = fontFamily
    const mainBlock = fitTextBlock(ctx, String(scene.text || ''), {
      maxWidth: textMaxWidth,
      maxLines: 4,
      maxSize: 88,
      minSize: 50,
      weight: 800,
      fontFamily,
      lineHeight: 1.08,
    })
    const mainTop = height - 560
    drawLines(
      ctx,
      mainBlock.lines,
      textX,
      mainTop,
      mainBlock.fontSize,
      1.08,
      '#f2f7f9',
    )

    const ctaTop =
      mainTop + mainBlock.lines.length * mainBlock.fontSize * 1.08 + 30
    if (cta && sceneIndex === sceneCount - 1 && ctaTop < height - 160) {
      drawPill(ctx, cta, textX, ctaTop, {
        fontFamily,
        fontSize: 28,
        weight: 800,
        maxWidth: textMaxWidth - 30,
        bg: palette.accent,
        color: palette.ink,
        paddingX: 24,
        paddingY: 14,
      })
    } else if (sceneIndex === 0 && occasion) {
      drawPill(ctx, occasion, textX, ctaTop, {
        fontFamily,
        fontSize: 24,
        weight: 700,
        maxWidth: textMaxWidth - 30,
        bg: 'rgba(242, 247, 249, 0.92)',
        color: '#0a1b33',
        paddingX: 18,
        paddingY: 10,
      })
    }

    // Scene progress dots near the bottom safe area.
    const dotGap = 22
    const dotsWidth = (sceneCount - 1) * dotGap
    const dotStart = width / 2 - dotsWidth / 2
    for (let index = 0; index < sceneCount; index += 1) {
      ctx.beginPath()
      ctx.arc(
        dotStart + index * dotGap,
        height - 70,
        index === sceneIndex ? 8 : 5,
        0,
        Math.PI * 2,
      )
      ctx.fillStyle =
        index === sceneIndex ? palette.accent : 'rgba(242, 247, 249, 0.5)'
      ctx.fill()
    }
    return
  }

  const textX = 48
  const textMaxWidth = width - textX * 2
  if (businessName) {
    drawPill(ctx, businessName, textX, 48, {
      fontFamily,
      fontSize: 27,
      weight: 700,
      maxWidth: 520,
      bg: 'rgba(242, 247, 249, 0.94)',
      color: '#0a1b33',
      paddingX: 20,
      paddingY: 12,
    })
  }
  if (occasion) {
    drawPill(ctx, occasion, textX, height - 620, {
      fontFamily,
      fontSize: 23,
      weight: 700,
      maxWidth: textMaxWidth - 60,
      bg: palette.accent,
      color: palette.ink,
      paddingX: 18,
      paddingY: 10,
    })
  }

  ctx.fontWeight = 800
  ctx.fontFamily = fontFamily
  const headlineBlock = fitTextBlock(ctx, headline, {
    maxWidth: textMaxWidth,
    maxLines: 4,
    maxSize: 82,
    minSize: 46,
    weight: 800,
    fontFamily,
    lineHeight: 1.1,
  })
  const headlineTop = height - 540
  drawLines(ctx, headlineBlock.lines, textX, headlineTop, headlineBlock.fontSize, 1.1, '#f2f7f9')

  const bodyTop = headlineTop + headlineBlock.lines.length * headlineBlock.fontSize * 1.1 + 22
  if (body && bodyTop < height - 160) {
    ctx.fontWeight = 400
    ctx.fontFamily = fontFamily
    const bodyBlock = fitTextBlock(ctx, body, {
      maxWidth: textMaxWidth,
      maxLines: 2,
      maxSize: 29,
      minSize: 22,
      weight: 400,
      fontFamily,
      lineHeight: 1.3,
    })
    drawLines(ctx, bodyBlock.lines, textX, bodyTop, bodyBlock.fontSize, 1.3, 'rgba(242, 247, 249, 0.9)')
  }
  if (cta) {
    drawPill(ctx, cta, textX, height - 118, {
      fontFamily,
      fontSize: 27,
      weight: 800,
      maxWidth: textMaxWidth - 30,
      bg: palette.accent,
      color: palette.ink,
      paddingX: 22,
      paddingY: 13,
    })
  }
}
