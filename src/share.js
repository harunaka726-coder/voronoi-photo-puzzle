import {
  compressToEncodedURIComponent,
  decompressFromEncodedURIComponent,
} from 'lz-string'

const MAX_SHARE_CHARS = 120000
const BOARD = 1000

/** Cover-crop image into a square JPEG data URL. */
export function imageToSquareDataUrl(source, size = 720, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    if (/^https?:\/\//i.test(source) && !source.startsWith(window.location.origin)) {
      img.crossOrigin = 'anonymous'
    }
    img.onload = () => {
      try {
        resolve(imageElementToDataUrl(img, size, quality))
      } catch (err) {
        reject(err)
      }
    }
    img.onerror = () => reject(new Error('image load failed'))
    img.src = source
  })
}

/** Sync compress from an already-loaded Image / canvas (no reload wait). */
export function imageElementToDataUrl(img, size = 240, quality = 0.35) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  const w = img.naturalWidth || img.width
  const h = img.naturalHeight || img.height
  const side = Math.min(w, h)
  const sx = (w - side) / 2
  const sy = (h - side) / 2
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size)
  return canvas.toDataURL('image/jpeg', quality)
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

function packOrigins(origins) {
  return origins.map((p) => [
    Math.max(0, Math.min(255, Math.round((p.originX / BOARD) * 255))),
    Math.max(0, Math.min(255, Math.round((p.originY / BOARD) * 255))),
  ])
}

function unpackOrigins(packed) {
  return packed.map(([x, y]) => [(x / 255) * BOARD, (y / 255) * BOARD])
}

export function encodeSharePayload({ imageDataUrl, pieceCount, origins }) {
  const payload = {
    v: 2,
    n: pieceCount,
    i: imageDataUrl,
    o: packOrigins(origins),
  }
  const compressed = compressToEncodedURIComponent(JSON.stringify(payload))
  if (!compressed || compressed.length > MAX_SHARE_CHARS) {
    throw new Error('payload too large')
  }
  return compressed
}

export function decodeSharePayload(encoded) {
  if (!encoded) return null
  try {
    const raw = decompressFromEncodedURIComponent(encoded)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (!data?.i || !data?.n) return null
    if (data.v >= 2 && Array.isArray(data.o)) {
      data.o = unpackOrigins(data.o)
    }
    return data
  } catch {
    return null
  }
}

export function buildShareUrl(encoded) {
  const base = `${window.location.origin}${window.location.pathname}`
  return `${base}#/play?p=${encoded}`
}

/**
 * Fast share image: snapshot of the live Voronoi board canvas (no image reload).
 */
export async function boardCanvasToShareFile(boardCanvas, { finishSec = null } = {}) {
  const side = Math.min(640, Math.max(boardCanvas.width || 480, 360))
  const captionH = 52
  const canvas = document.createElement('canvas')
  canvas.width = side
  canvas.height = side + captionH
  const ctx = canvas.getContext('2d')

  ctx.fillStyle = '#FAF8F2'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(boardCanvas, 0, 0, side, side)

  const strip = ['#456D22', '#FDBB02', '#F96441', '#3B5E95']
  strip.forEach((c, i) => {
    ctx.fillStyle = c
    ctx.fillRect((side / 4) * i, side, side / 4, 4)
  })

  ctx.fillStyle = '#1A2228'
  ctx.textAlign = 'center'
  ctx.font = '600 16px Roboto, system-ui, sans-serif'
  ctx.fillText(
    finishSec != null
      ? `Solved in ${finishSec}s — Voronoi Photo Puzzle`
      : 'Challenge this Voronoi Photo Puzzle!',
    side / 2,
    side + 34,
  )

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('toBlob failed'))),
      'image/jpeg',
      0.8,
    )
  })
  return new File([blob], 'voronoi-photo-puzzle.jpg', { type: 'image/jpeg' })
}

async function tryShorten(fetcher, signal) {
  const url = await fetcher(signal)
  if (!url || typeof url !== 'string') throw new Error('empty')
  const trimmed = url.trim()
  if (!/^https?:\/\//i.test(trimmed) || trimmed.length > 120) throw new Error('bad')
  return trimmed
}

export async function shortenUrl(longUrl, timeoutMs = 2200) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const { signal } = controller

  const attempts = [
    async (sig) => {
      const res = await fetch('https://cleanuri.com/api/v1/shorten', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `url=${encodeURIComponent(longUrl)}`,
        signal: sig,
      })
      if (!res.ok) throw new Error('cleanuri')
      const data = await res.json()
      return data?.result_url
    },
    async (sig) => {
      const res = await fetch(
        `https://is.gd/create.php?format=json&url=${encodeURIComponent(longUrl)}`,
        { signal: sig },
      )
      if (!res.ok) throw new Error('is.gd')
      const data = await res.json()
      return data?.shorturl
    },
    async (sig) => {
      // CORS proxy fallback for is.gd plain text
      const target = `https://is.gd/create.php?format=simple&url=${encodeURIComponent(longUrl)}`
      const res = await fetch(
        `https://api.allorigins.win/raw?url=${encodeURIComponent(target)}`,
        { signal: sig },
      )
      if (!res.ok) throw new Error('proxy')
      return (await res.text()).trim()
    },
  ]

  try {
    return await Promise.any(attempts.map((fn) => tryShorten(fn, signal)))
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Share Voronoi board IMAGE + shortened playable URL when possible.
 * File + shorten run in parallel; shorten is hard-capped so the sheet opens fast.
 */
export function getHomeUrl() {
  return `${window.location.origin}${window.location.pathname || '/'}`
}

export async function shareChallenge({
  shareFile,
  playUrl,
  finishSec = null,
}) {
  const homeUrl = getHomeUrl()
  const [file, short] = await Promise.all([
    shareFile instanceof Promise ? shareFile : Promise.resolve(shareFile),
    playUrl ? shortenUrl(playUrl) : Promise.resolve(null),
  ])

  // Prefer shortened challenge link; fall back to site home (never the huge hash URL)
  const link = short || homeUrl
  const text =
    finishSec != null
      ? `I solved this Voronoi Photo Puzzle in ${finishSec}s! ${link}`
      : `Challenge this Voronoi Photo Puzzle! ${link}`

  const canFileShare =
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })

  if (canFileShare) {
    try {
      await navigator.share({
        files: [file],
        title: 'Voronoi Photo Puzzle',
        text,
        url: link,
      })
      return { method: 'native-image', url: link, text }
    } catch (err) {
      if (err?.name === 'AbortError') return { method: 'cancelled', url: link, text }
      // Some browsers reject { files, url } together — retry files + text only
      try {
        await navigator.share({
          files: [file],
          title: 'Voronoi Photo Puzzle',
          text,
        })
        return { method: 'native-image', url: link, text }
      } catch (err2) {
        if (err2?.name === 'AbortError') return { method: 'cancelled', url: link, text }
      }
    }
  }

  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: 'Voronoi Photo Puzzle',
        text:
          finishSec != null
            ? `I solved this Voronoi Photo Puzzle in ${finishSec}s!`
            : 'Challenge this Voronoi Photo Puzzle!',
        url: link,
      })
      return { method: 'native-link', url: link, text }
    } catch (err) {
      if (err?.name === 'AbortError') return { method: 'cancelled', url: link, text }
    }
  }

  // Desktop: copy text (short or home) + download image
  await navigator.clipboard.writeText(text)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  a.click()
  URL.revokeObjectURL(a.href)
  return { method: 'clipboard', url: link, text }
}
