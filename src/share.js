import {
  compressToEncodedURIComponent,
  decompressFromEncodedURIComponent,
} from 'lz-string'

const MAX_SHARE_CHARS = 700000

/** Cover-crop image into a square JPEG data URL. */
export function imageToSquareDataUrl(source, size = 720, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    // Only set CORS for remote URLs; same-origin / data: work without it
    if (/^https?:\/\//i.test(source) && !source.startsWith(window.location.origin)) {
      img.crossOrigin = 'anonymous'
    }
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        const side = Math.min(img.naturalWidth, img.naturalHeight)
        const sx = (img.naturalWidth - side) / 2
        const sy = (img.naturalHeight - side) / 2
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size)
        resolve(canvas.toDataURL('image/jpeg', quality))
      } catch (err) {
        reject(err)
      }
    }
    img.onerror = () => reject(new Error('image load failed'))
    img.src = source
  })
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export function encodeSharePayload({ imageDataUrl, pieceCount, origins }) {
  const payload = {
    v: 1,
    n: pieceCount,
    i: imageDataUrl,
    o: origins.map((p) => [Math.round(p.originX), Math.round(p.originY)]),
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
    return data
  } catch {
    return null
  }
}

export function buildShareUrl(encoded) {
  const base = `${window.location.origin}${window.location.pathname}`
  return `${base}#/play?p=${encoded}`
}
