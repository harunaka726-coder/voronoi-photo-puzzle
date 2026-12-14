import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Delaunay } from 'd3-delaunay'
import { t } from './i18n'
import {
  buildShareUrl,
  decodeSharePayload,
  encodeSharePayload,
  fileToDataUrl,
  imageToSquareDataUrl,
} from './share'

const SNAP_THRESHOLD = 15
const PIECE_OPTIONS = [12, 20, 36]
const GAP_COLORS = ['#456D22', '#FDBB02', '#F96441', '#3B5E95']
const BOARD = 1000
const DEMO_IMAGE = '/sample/demo.jpeg'
const MIN_POINT_SEP = 8

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v))
}

function Icon({ name, size = 22 }) {
  const p = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  }
  if (name === 'upload') {
    return (
      <svg {...p}>
        <path d="M12 16V4" />
        <path d="m7 9 5-5 5 5" />
        <path d="M4 20h16" />
      </svg>
    )
  }
  if (name === 'image') {
    return (
      <svg {...p}>
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <circle cx="9" cy="9" r="1.5" fill="currentColor" stroke="none" />
        <path d="m21 15-4.5-4.5L7 20" />
      </svg>
    )
  }
  if (name === 'share') {
    return (
      <svg {...p}>
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="m8.6 13.5 6.8 4" />
        <path d="m15.4 6.5-6.8 4" />
      </svg>
    )
  }
  if (name === 'shuffle') {
    return (
      <svg {...p}>
        <path d="M16 3h5v5" />
        <path d="M4 20 21 3" />
        <path d="M21 16v5h-5" />
        <path d="M15 15l6 6" />
        <path d="M4 4l5 5" />
      </svg>
    )
  }
  if (name === 'seed') {
    return (
      <svg {...p}>
        <circle cx="12" cy="12" r="3" />
        <circle cx="12" cy="12" r="8" />
      </svg>
    )
  }
  if (name === 'borders') {
    return (
      <svg {...p}>
        <path d="M4 7h16" />
        <path d="M4 12h16" />
        <path d="M4 17h16" />
        <path d="M8 4v16" />
        <path d="M16 4v16" />
      </svg>
    )
  }
  if (name === 'check') {
    return (
      <svg {...p} strokeWidth={2.5}>
        <path d="M5 13l4 4L19 7" />
      </svg>
    )
  }
  return null
}

function createSeedPoints(count, width, height, origins) {
  if (origins?.length === count) {
    return origins.map((o, id) => ({
      id,
      originX: o[0],
      originY: o[1],
      x: o[0],
      y: o[1],
      locked: false,
    }))
  }

  const cols = Math.ceil(Math.sqrt(count))
  const rows = Math.ceil(count / cols)
  const cellW = width / cols
  const cellH = height / rows
  const margin = Math.min(cellW, cellH) * 0.18
  const points = []
  let id = 0

  for (let r = 0; r < rows && points.length < count; r += 1) {
    for (let c = 0; c < cols && points.length < count; c += 1) {
      const jitterX = (Math.random() - 0.5) * (cellW - margin * 2)
      const jitterY = (Math.random() - 0.5) * (cellH - margin * 2)
      const originX = clamp(c * cellW + cellW / 2 + jitterX, margin, width - margin)
      const originY = clamp(r * cellH + cellH / 2 + jitterY, margin, height - margin)
      points.push({
        id: id++,
        originX,
        originY,
        x: originX,
        y: originY,
        locked: false,
      })
    }
  }
  return points
}

function scatterPoints(points, width, height) {
  const margin = width * 0.06
  return points.map((p) => {
    let x
    let y
    let attempts = 0
    do {
      x = margin + Math.random() * (width - margin * 2)
      y = margin + Math.random() * (height - margin * 2)
      attempts += 1
    } while (attempts < 40 && Math.hypot(x - p.originX, y - p.originY) < width * 0.12)
    return { ...p, x, y, locked: false }
  })
}

function assignGapColors(points) {
  if (!points.length) return points
  let delaunay
  try {
    delaunay = Delaunay.from(
      points,
      (d) => d.x,
      (d) => d.y,
    )
  } catch {
    return points.map((p, i) => ({
      ...p,
      gapColor: GAP_COLORS[i % GAP_COLORS.length],
    }))
  }

  const assigned = new Array(points.length).fill(null)
  const order = [...Array(points.length).keys()].sort(() => Math.random() - 0.5)

  for (const i of order) {
    const used = new Set()
    try {
      for (const j of delaunay.neighbors(i)) {
        if (assigned[j] != null) used.add(assigned[j])
      }
    } catch {
      /* ignore */
    }
    const available = GAP_COLORS.filter((c) => !used.has(c))
    const pool = available.length ? available : GAP_COLORS
    assigned[i] = pool[Math.floor(Math.random() * pool.length)]
  }

  return points.map((p, i) => ({ ...p, gapColor: assigned[i] }))
}

function separatePoints(points, width, height) {
  const next = points.map((p) => ({ ...p }))
  for (let i = 0; i < next.length; i += 1) {
    for (let j = i + 1; j < next.length; j += 1) {
      const dx = next[j].x - next[i].x
      const dy = next[j].y - next[i].y
      const dist = Math.hypot(dx, dy) || 0.001
      if (dist < MIN_POINT_SEP) {
        const push = (MIN_POINT_SEP - dist) / 2 + 0.5
        const ux = dx / dist
        const uy = dy / dist
        if (!next[i].locked) {
          next[i].x = clamp(next[i].x - ux * push, 4, width - 4)
          next[i].y = clamp(next[i].y - uy * push, 4, height - 4)
        }
        if (!next[j].locked) {
          next[j].x = clamp(next[j].x + ux * push, 4, width - 4)
          next[j].y = clamp(next[j].y + uy * push, 4, height - 4)
        }
      }
    }
  }
  return next
}

export default function VoronoiPhotoPuzzle({ lang, setToolbar }) {
  const [searchParams] = useSearchParams()
  const payload = searchParams.get('p')
  const [pieceCount, setPieceCount] = useState(20)
  const [imageSrc, setImageSrc] = useState(DEMO_IMAGE)
  const [showSeeds, setShowSeeds] = useState(true)
  const [showBorders, setShowBorders] = useState(true)
  const [solvedCount, setSolvedCount] = useState(0)
  const [completed, setCompleted] = useState(false)
  const [toast, setToast] = useState('')
  const [boardSize, setBoardSize] = useState(320)

  const canvasRef = useRef(null)
  const wrapRef = useRef(null)
  const fileInputRef = useRef(null)
  const imgRef = useRef(null)
  const pointsRef = useRef([])
  const dragIdRef = useRef(null)
  const rafRef = useRef(0)
  const needsDrawRef = useRef(true)
  const showSeedsRef = useRef(showSeeds)
  const showBordersRef = useRef(showBorders)
  const completedRef = useRef(completed)
  const shareBusyRef = useRef(false)

  useEffect(() => {
    showSeedsRef.current = showSeeds
    needsDrawRef.current = true
  }, [showSeeds])

  useEffect(() => {
    showBordersRef.current = showBorders
    needsDrawRef.current = true
  }, [showBorders])

  useEffect(() => {
    completedRef.current = completed
    needsDrawRef.current = true
  }, [completed])

  const updateSolved = useCallback((pts) => {
    const n = pts.filter((p) => p.locked || (p.x === p.originX && p.y === p.originY)).length
    setSolvedCount(n)
    if (pts.length && n === pts.length) {
      setCompleted(true)
      completedRef.current = true
    }
  }, [])

  const draw = useCallback(() => {
    const canvas = canvasRef.current
    const img = imgRef.current
    const points = pointsRef.current
    if (!canvas || !points.length) return

    const ctx = canvas.getContext('2d')
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const css = boardSize
    if (canvas.width !== Math.floor(css * dpr) || canvas.height !== Math.floor(css * dpr)) {
      canvas.width = Math.floor(css * dpr)
      canvas.height = Math.floor(css * dpr)
      canvas.style.width = `${css}px`
      canvas.style.height = `${css}px`
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const scale = css / BOARD
    ctx.clearRect(0, 0, css, css)
    ctx.fillStyle = '#FAF8F2'
    ctx.fillRect(0, 0, css, css)

    let cells = []
    try {
      const separated = separatePoints(points, BOARD, BOARD)
      const delaunay = Delaunay.from(
        separated,
        (d) => d.x,
        (d) => d.y,
      )
      const voronoi = delaunay.voronoi([0, 0, BOARD, BOARD])
      cells = separated.map((_, i) => voronoi.cellPolygon(i))
    } catch {
      cells = []
    }

    const done = completedRef.current

    points.forEach((point, i) => {
      const cell = cells[i]
      // d3-delaunay: [[x,y], [x,y], ...]
      if (!cell || cell.length < 3) return

      ctx.save()
      ctx.beginPath()
      ctx.moveTo(cell[0][0] * scale, cell[0][1] * scale)
      for (let k = 1; k < cell.length; k += 1) {
        ctx.lineTo(cell[k][0] * scale, cell[k][1] * scale)
      }
      ctx.closePath()
      ctx.clip()

      if (!done) {
        ctx.fillStyle = point.gapColor || GAP_COLORS[i % GAP_COLORS.length]
        ctx.fillRect(0, 0, css, css)
      }

      if (img && img.complete && img.naturalWidth) {
        const dx = (point.x - point.originX) * scale
        const dy = (point.y - point.originY) * scale
        ctx.drawImage(img, dx, dy, css, css)
      }
      ctx.restore()

      if (showBordersRef.current && !done) {
        ctx.beginPath()
        ctx.moveTo(cell[0][0] * scale, cell[0][1] * scale)
        for (let k = 1; k < cell.length; k += 1) {
          ctx.lineTo(cell[k][0] * scale, cell[k][1] * scale)
        }
        ctx.closePath()
        ctx.strokeStyle = '#FAF8F2'
        ctx.lineWidth = Math.max(1.5, css * 0.004)
        ctx.stroke()
        ctx.strokeStyle = 'rgba(26,34,40,0.28)'
        ctx.lineWidth = Math.max(0.75, css * 0.0015)
        ctx.stroke()
      }
    })

    if (showSeedsRef.current && !done) {
      const r = Math.max(5, css * 0.014)
      points.forEach((point) => {
        if (point.locked) {
          ctx.beginPath()
          ctx.arc(point.x * scale, point.y * scale, r * 0.55, 0, Math.PI * 2)
          ctx.fillStyle = '#456D22'
          ctx.fill()
          return
        }
        ctx.beginPath()
        ctx.arc(point.x * scale, point.y * scale, r, 0, Math.PI * 2)
        ctx.fillStyle = '#FAF8F2'
        ctx.fill()
        ctx.strokeStyle = '#1A2228'
        ctx.lineWidth = Math.max(1.2, r * 0.28)
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(point.x * scale, point.y * scale, r * 0.28, 0, Math.PI * 2)
        ctx.fillStyle = '#3B5E95'
        ctx.fill()
      })
    }
  }, [boardSize])

  useEffect(() => {
    let alive = true
    const loop = () => {
      if (!alive) return
      if (needsDrawRef.current) {
        needsDrawRef.current = false
        try {
          draw()
        } catch (err) {
          console.error(err)
        }
      }
      rafRef.current = requestAnimationFrame(loop)
    }
    rafRef.current = requestAnimationFrame(loop)
    return () => {
      alive = false
      cancelAnimationFrame(rafRef.current)
    }
  }, [draw])

  const loadImageAndDeal = useCallback(
    async (src, count, { scatter = true, origins = null } = {}) => {
      try {
        const square = await imageToSquareDataUrl(src, 720, 0.85)
        setImageSrc(square)
        const img = new Image()
        img.decoding = 'async'
        await new Promise((resolve, reject) => {
          img.onload = resolve
          img.onerror = reject
          img.src = square
        })
        imgRef.current = img

        let pts = createSeedPoints(count, BOARD, BOARD, origins)
        pts = assignGapColors(scatter ? scatterPoints(pts, BOARD, BOARD) : pts)
        pointsRef.current = pts
        setPieceCount(count)
        setCompleted(false)
        completedRef.current = false
        updateSolved(pts)
        needsDrawRef.current = true
      } catch (err) {
        console.error(err)
      }
    },
    [updateSolved],
  )

  // Shared / initial load
  useEffect(() => {
    const shared = payload ? decodeSharePayload(payload) : null
    if (shared) {
      loadImageAndDeal(shared.i, shared.n, {
        scatter: true,
        origins: shared.o,
      })
    } else {
      loadImageAndDeal(DEMO_IMAGE, pieceCount, { scatter: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payload])

  // Resize board to fill available area (square)
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return undefined
    const ro = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect
      const next = Math.max(180, Math.floor(Math.min(width, height)))
      setBoardSize(next)
      needsDrawRef.current = true
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const localFromEvent = (event) => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * BOARD
    const y = ((event.clientY - rect.top) / rect.height) * BOARD
    return { x, y }
  }

  const hitTest = (x, y) => {
    const pts = pointsRef.current
    let best = null
    let bestDist = Infinity
    const threshold = BOARD * 0.04
    for (const p of pts) {
      if (p.locked) continue
      const d = Math.hypot(p.x - x, p.y - y)
      if (d < threshold && d < bestDist) {
        best = p.id
        bestDist = d
      }
    }
    return best
  }

  const onPointerDown = (event) => {
    const local = localFromEvent(event)
    if (!local) return
    const id = hitTest(local.x, local.y)
    if (id == null) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragIdRef.current = id
    setCompleted(false)
    completedRef.current = false
  }

  const onPointerMove = (event) => {
    const id = dragIdRef.current
    if (id == null) return
    const local = localFromEvent(event)
    if (!local) return

    const pts = pointsRef.current.map((p) => {
      if (p.id !== id || p.locked) return p
      let x = clamp(local.x, 4, BOARD - 4)
      let y = clamp(local.y, 4, BOARD - 4)
      let locked = false
      const dist = Math.hypot(x - p.originX, y - p.originY)
      if (dist <= SNAP_THRESHOLD) {
        x = p.originX
        y = p.originY
        locked = true
      }
      return { ...p, x, y, locked }
    })

    pointsRef.current = separatePoints(pts, BOARD, BOARD)
    needsDrawRef.current = true

    const dragged = pointsRef.current.find((p) => p.id === id)
    if (dragged?.locked) {
      dragIdRef.current = null
      updateSolved(pointsRef.current)
    }
  }

  const onPointerUp = () => {
    if (dragIdRef.current == null) return
    const id = dragIdRef.current
    dragIdRef.current = null
    pointsRef.current = pointsRef.current.map((p) => {
      if (p.id !== id || p.locked) return p
      if (Math.hypot(p.x - p.originX, p.y - p.originY) <= SNAP_THRESHOLD) {
        return { ...p, x: p.originX, y: p.originY, locked: true }
      }
      return p
    })
    updateSolved(pointsRef.current)
    needsDrawRef.current = true
  }

  const shuffle = () => {
    const pts = assignGapColors(scatterPoints(pointsRef.current, BOARD, BOARD))
    pointsRef.current = pts
    setCompleted(false)
    completedRef.current = false
    updateSolved(pts)
    needsDrawRef.current = true
  }

  const changePieceCount = (n) => {
    loadImageAndDeal(imageSrc || DEMO_IMAGE, n, { scatter: true })
  }

  const onUpload = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const raw = await fileToDataUrl(file)
      await loadImageAndDeal(raw, pieceCount, { scatter: true })
    } catch (err) {
      console.error(err)
    }
  }

  const onDemo = () => {
    loadImageAndDeal(DEMO_IMAGE, pieceCount, { scatter: true })
  }

  const onShare = async () => {
    if (shareBusyRef.current) return
    shareBusyRef.current = true
    try {
      const compact = await imageToSquareDataUrl(imageSrc, 560, 0.62)
      const encoded = encodeSharePayload({
        imageDataUrl: compact,
        pieceCount,
        origins: pointsRef.current,
      })
      const url = buildShareUrl(encoded)
      await navigator.clipboard.writeText(url)
      setToast(t(lang, 'shareCopied'))
      setTimeout(() => setToast(''), 2200)
    } catch (err) {
      console.error(err)
      setToast(t(lang, 'shareFailed'))
      setTimeout(() => setToast(''), 2800)
    } finally {
      shareBusyRef.current = false
    }
  }

  // Toolbar injected into Layout header
  useEffect(() => {
    if (!setToolbar) return undefined
    const pieceColors = ['#456D22', '#FDBB02', '#F96441']
    setToolbar(
      <>
        <div className="piece-group" role="group" aria-label={t(lang, 'pieces')}>
          {PIECE_OPTIONS.map((n, i) => {
            const active = pieceCount === n
            return (
              <button
                key={n}
                type="button"
                className="piece-chip"
                aria-pressed={active}
                onClick={() => changePieceCount(n)}
                style={{
                  background: active ? pieceColors[i] : 'transparent',
                  color: active ? '#FAF8F2' : '#1A2228',
                }}
              >
                {n}
              </button>
            )
          })}
        </div>

        <button
          type="button"
          className="icon-btn"
          aria-pressed={showSeeds}
          aria-label={t(lang, 'showSeeds')}
          title={t(lang, 'showSeeds')}
          onClick={() => setShowSeeds((v) => !v)}
          style={{
            background: showSeeds ? '#3B5E95' : '#FAF8F2',
            color: showSeeds ? '#FAF8F2' : '#1A2228',
          }}
        >
          <Icon name="seed" />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-pressed={showBorders}
          aria-label={t(lang, 'showBorders')}
          title={t(lang, 'showBorders')}
          onClick={() => setShowBorders((v) => !v)}
          style={{
            background: showBorders ? '#456D22' : '#FAF8F2',
            color: showBorders ? '#FAF8F2' : '#1A2228',
          }}
        >
          <Icon name="borders" />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label={t(lang, 'upload')}
          title={t(lang, 'upload')}
          onClick={() => fileInputRef.current?.click()}
          style={{ background: '#FAF8F2', color: '#3B5E95' }}
        >
          <Icon name="upload" />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label={t(lang, 'demo')}
          title={t(lang, 'demo')}
          onClick={onDemo}
          style={{ background: '#FAF8F2', color: '#456D22' }}
        >
          <Icon name="image" />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label={t(lang, 'share')}
          title={t(lang, 'share')}
          onClick={onShare}
          style={{ background: '#FAF8F2', color: '#F96441' }}
        >
          <Icon name="share" />
        </button>
      </>,
    )
    return () => setToolbar(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, pieceCount, showSeeds, showBorders, imageSrc, setToolbar])

  const total = pointsRef.current.length || pieceCount
  const progress = total ? solvedCount / total : 0

  return (
    <div className="game-root">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={onUpload}
      />

      <div className="board-wrap" ref={wrapRef}>
        <div className="board-frame" style={{ width: boardSize, height: boardSize }}>
          <canvas
            ref={canvasRef}
            className="board-canvas"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          />
          {completed && (
            <div className="complete-overlay">
              <div className="complete-badge celebrate-banner">
                <Icon name="check" size={30} />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="game-bar">
        <div className="progress-pill">
          <span className="progress-count">
            {solvedCount}/{total}
          </span>
          <div
            className="progress-track"
            role="progressbar"
            aria-valuenow={solvedCount}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-label={t(lang, 'progress')}
          >
            <div className="progress-fill" style={{ width: `${progress * 100}%` }} />
          </div>
          <span className="progress-dot" aria-hidden />
        </div>
        <button
          type="button"
          className="fab"
          aria-label={t(lang, 'shuffle')}
          title={t(lang, 'shuffle')}
          onClick={shuffle}
        >
          <Icon name="shuffle" size={26} />
        </button>
      </div>

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
