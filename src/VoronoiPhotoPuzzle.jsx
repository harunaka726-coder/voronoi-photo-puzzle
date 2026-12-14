import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Delaunay } from 'd3-delaunay'
import { t } from './i18n'
import {
  boardCanvasToShareFile,
  buildShareUrl,
  decodeSharePayload,
  encodeSharePayload,
  fileToDataUrl,
  imageElementToDataUrl,
  imageToSquareDataUrl,
  shareChallenge,
} from './share'

const SNAP_THRESHOLD = 15
const PIECE_OPTIONS = [6, 12, 20, 36]
const SEED_COLORS = [null, '#FAF8F2', '#1A2228'] // 0=hidden → 1=white → 2=black
const GAP_COLORS = ['#456D22', '#FDBB02', '#F96441', '#3B5E95']
const BOARD = 1000
const DEMO_IMAGE = '/sample/demo.jpg'
const MIN_POINT_SEP = 8
const AUTOPLAY_MS = 30000

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v))
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}

function Icon({ name, size = 24 }) {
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
      <svg {...p} fill="currentColor" stroke="none">
        <circle cx="12" cy="12" r="6" />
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
  if (name === 'play') {
    return (
      <svg {...p} fill="currentColor" stroke="none">
        <path d="M8 5v14l11-7z" />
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

export default function VoronoiPhotoPuzzle({ lang }) {
  const [searchParams] = useSearchParams()
  const payload = searchParams.get('p')
  const [pieceCount, setPieceCount] = useState(12)
  const [imageSrc, setImageSrc] = useState(DEMO_IMAGE)
  const [seedMode, setSeedMode] = useState(0) // 0 hidden → 1 white → 2 black
  const [showBorders, setShowBorders] = useState(false)
  const [started, setStarted] = useState(false)
  const [solvedCount, setSolvedCount] = useState(0)
  const [completed, setCompleted] = useState(false)
  const [toast, setToast] = useState('')
  const [boardSize, setBoardSize] = useState(0)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [finishSec, setFinishSec] = useState(null)
  const [targetOpen, setTargetOpen] = useState(false)
  const [autoplaying, setAutoplaying] = useState(false)
  const [autoProgress, setAutoProgress] = useState(0)

  const canvasRef = useRef(null)
  const wrapRef = useRef(null)
  const frameRef = useRef(null)
  const fileInputRef = useRef(null)
  const imgRef = useRef(null)
  const pointsRef = useRef([])
  const dragIdRef = useRef(null)
  const rafRef = useRef(0)
  const needsDrawRef = useRef(true)
  const seedModeRef = useRef(seedMode)
  const showBordersRef = useRef(showBorders)
  const completedRef = useRef(completed)
  const startedRef = useRef(started)
  const autoplayingRef = useRef(false)
  const autoRafRef = useRef(0)
  const autoFromRef = useRef([])
  const autoProgressRef = useRef(0)
  const autoPlayingForwardRef = useRef(false)
  const autoAnchorRef = useRef({ t0: 0, u0: 0 })
  const shareBusyRef = useRef(false)
  const startAtRef = useRef(0)
  const timerRef = useRef(0)

  useEffect(() => {
    seedModeRef.current = seedMode
    needsDrawRef.current = true
  }, [seedMode])

  useEffect(() => {
    showBordersRef.current = showBorders
    needsDrawRef.current = true
  }, [showBorders])

  useEffect(() => {
    completedRef.current = completed
    needsDrawRef.current = true
  }, [completed])

  useEffect(() => {
    startedRef.current = started
  }, [started])

  useEffect(() => {
    autoplayingRef.current = autoplaying
  }, [autoplaying])

  useEffect(() => {
    if (!started || completed || autoplaying) return undefined
    timerRef.current = window.setInterval(() => {
      setElapsedSec(Math.floor((performance.now() - startAtRef.current) / 1000))
    }, 200)
    return () => window.clearInterval(timerRef.current)
  }, [started, completed, autoplaying])

  const applyAutoProgress = useCallback((u) => {
    const from = autoFromRef.current
    if (!from.length) return
    const t = clamp(u, 0, 1)
    const e = easeInOutCubic(t)
    pointsRef.current = from.map((s) => ({
      id: s.id,
      originX: s.originX,
      originY: s.originY,
      gapColor: s.gapColor,
      x: s.fromX + (s.originX - s.fromX) * e,
      y: s.fromY + (s.originY - s.fromY) * e,
      locked: t >= 1,
    }))
    autoProgressRef.current = t
    setAutoProgress(t)
    setSolvedCount(t >= 1 ? from.length : Math.floor(t * from.length))
    needsDrawRef.current = true
  }, [])

  const stopAutoplay = useCallback(() => {
    if (autoRafRef.current) {
      cancelAnimationFrame(autoRafRef.current)
      autoRafRef.current = 0
    }
    autoPlayingForwardRef.current = false
    autoplayingRef.current = false
    autoFromRef.current = []
    autoProgressRef.current = 0
    setAutoplaying(false)
    setAutoProgress(0)
  }, [])

  const startAutoForward = useCallback(() => {
    if (autoProgressRef.current >= 1) {
      autoPlayingForwardRef.current = false
      return
    }
    autoPlayingForwardRef.current = true
    autoAnchorRef.current = {
      t0: performance.now(),
      u0: autoProgressRef.current,
    }
    const tick = (now) => {
      if (!autoplayingRef.current || !autoPlayingForwardRef.current) {
        autoRafRef.current = 0
        return
      }
      const { t0, u0 } = autoAnchorRef.current
      const next = Math.min(1, u0 + (now - t0) / AUTOPLAY_MS)
      applyAutoProgress(next)
      if (next < 1) {
        autoRafRef.current = requestAnimationFrame(tick)
      } else {
        autoRafRef.current = 0
        autoPlayingForwardRef.current = false
      }
    }
    if (autoRafRef.current) cancelAnimationFrame(autoRafRef.current)
    autoRafRef.current = requestAnimationFrame(tick)
  }, [applyAutoProgress])

  const resetRunState = useCallback(() => {
    stopAutoplay()
    setStarted(false)
    startedRef.current = false
    setSeedMode(0)
    seedModeRef.current = 0
    setCompleted(false)
    completedRef.current = false
    setElapsedSec(0)
    setFinishSec(null)
    setTargetOpen(false)
    startAtRef.current = 0
  }, [stopAutoplay])

  useEffect(() => () => stopAutoplay(), [stopAutoplay])

  const updateSolved = useCallback((pts) => {
    const n = pts.filter((p) => p.locked || (p.x === p.originX && p.y === p.originY)).length
    setSolvedCount(n)
    if (pts.length && n === pts.length && startedRef.current) {
      setCompleted(true)
      completedRef.current = true
      const sec = Math.max(
        0,
        Math.round((performance.now() - startAtRef.current) / 1000),
      )
      setFinishSec(sec)
      setElapsedSec(sec)
      setSeedMode(0)
      seedModeRef.current = 0
      needsDrawRef.current = true
    }
  }, [])

  const draw = useCallback(() => {
    const canvas = canvasRef.current
    const img = imgRef.current
    const points = pointsRef.current
    if (!canvas || !points.length || boardSize < 80) return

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
      // During autoplay scrub, keep exact lerp positions (no separation nudging)
      const forMesh = autoplayingRef.current ? points : separatePoints(points, BOARD, BOARD)
      const delaunay = Delaunay.from(
        forMesh,
        (d) => d.x,
        (d) => d.y,
      )
      const voronoi = delaunay.voronoi([0, 0, BOARD, BOARD])
      cells = forMesh.map((_, i) => voronoi.cellPolygon(i))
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

    const seedColor = SEED_COLORS[seedModeRef.current]
    if (seedColor && !done) {
      const r = Math.max(5, css * 0.013)
      points.forEach((point) => {
        ctx.beginPath()
        ctx.arc(point.x * scale, point.y * scale, point.locked ? r * 0.9 : r, 0, Math.PI * 2)
        ctx.fillStyle = point.locked ? '#456D22' : seedColor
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
        resetRunState()
        updateSolved(pts)
        needsDrawRef.current = true
      } catch (err) {
        console.error(err)
      }
    },
    [updateSolved, resetRunState],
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

  // Size board from wrap's allocated box (JS), not from child — stable on reload
  useEffect(() => {
    const wrap = wrapRef.current
    if (!wrap) return undefined

    const measure = () => {
      const w = wrap.clientWidth
      const h = wrap.clientHeight
      if (w < 120 || h < 120) return
      const next = Math.floor(Math.min(w, h))
      setBoardSize((prev) => {
        if (Math.abs(prev - next) <= 1) return prev
        needsDrawRef.current = true
        return next
      })
    }

    const ro = new ResizeObserver(() => requestAnimationFrame(measure))
    ro.observe(wrap)
    const t1 = window.setTimeout(measure, 0)
    const t2 = window.setTimeout(measure, 50)
    const t3 = window.setTimeout(measure, 200)
    requestAnimationFrame(() => requestAnimationFrame(measure))
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      window.clearTimeout(t3)
      window.removeEventListener('resize', measure)
    }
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
    if (!startedRef.current || completedRef.current || autoplayingRef.current) return
    const local = localFromEvent(event)
    if (!local) return
    const id = hitTest(local.x, local.y)
    if (id == null) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragIdRef.current = id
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
    resetRunState()
    updateSolved(pts)
    needsDrawRef.current = true
  }

  const onStart = () => {
    if (!pointsRef.current.length || autoplayingRef.current) return
    // Re-scatter if already finished or not yet started cleanly
    if (completedRef.current || pointsRef.current.every((p) => p.locked)) {
      const pts = assignGapColors(scatterPoints(pointsRef.current, BOARD, BOARD))
      pointsRef.current = pts
      updateSolved(pts)
    }
    setStarted(true)
    startedRef.current = true
    setSeedMode(1)
    seedModeRef.current = 1
    setCompleted(false)
    completedRef.current = false
    setFinishSec(null)
    startAtRef.current = performance.now()
    setElapsedSec(0)
    needsDrawRef.current = true
  }

  const onAutoplay = () => {
    if (startedRef.current || autoplayingRef.current) return
    if (!pointsRef.current.length) return

    if (autoRafRef.current) {
      cancelAnimationFrame(autoRafRef.current)
      autoRafRef.current = 0
    }

    // Re-scatter if already home so the motion is visible
    let pts = pointsRef.current
    if (completedRef.current || pts.every((p) => p.locked || (p.x === p.originX && p.y === p.originY))) {
      pts = assignGapColors(scatterPoints(pts, BOARD, BOARD))
      pointsRef.current = pts
    }

    setCompleted(false)
    completedRef.current = false
    setFinishSec(null)
    setElapsedSec(0)
    setSeedMode(0)
    seedModeRef.current = 0
    setShowBorders(false)
    showBordersRef.current = false

    autoFromRef.current = pts.map((p) => ({
      id: p.id,
      fromX: p.x,
      fromY: p.y,
      originX: p.originX,
      originY: p.originY,
      gapColor: p.gapColor,
    }))

    autoplayingRef.current = true
    setAutoplaying(true)
    applyAutoProgress(0)
    startAutoForward()
  }

  const onAutoSliderInput = (event) => {
    if (!autoplayingRef.current) return
    autoPlayingForwardRef.current = false
    if (autoRafRef.current) {
      cancelAnimationFrame(autoRafRef.current)
      autoRafRef.current = 0
    }
    applyAutoProgress(Number(event.target.value))
  }

  const onAutoSliderCommit = () => {
    if (!autoplayingRef.current) return
    // Resume slow play from scrubbed position (if not finished)
    if (autoProgressRef.current < 1) startAutoForward()
  }

  const cycleSeedMode = () => {
    if (autoplayingRef.current) return
    setSeedMode((m) => (m + 1) % SEED_COLORS.length)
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
    const canvas = canvasRef.current
    const img = imgRef.current
    if (!canvas || !img) return
    shareBusyRef.current = true
    try {
      // Fresh board pixels (Voronoi), then snapshot + shorten in parallel
      needsDrawRef.current = false
      draw()
      const sec = completed ? finishSec : null
      const shareFile = boardCanvasToShareFile(canvas, { finishSec: sec })
      const compact = imageElementToDataUrl(img, 180, 0.3)
      const playUrl = buildShareUrl(
        encodeSharePayload({
          imageDataUrl: compact,
          pieceCount,
          origins: pointsRef.current,
        }),
      )
      const result = await shareChallenge({ shareFile, playUrl, finishSec: sec })
      if (result.method === 'cancelled') return
      const toastKey =
        result.method === 'native-image' || result.method === 'native-link'
          ? 'shareOpened'
          : result.method === 'download'
            ? 'shareDownloaded'
            : 'shareCopied'
      setToast(t(lang, toastKey))
      setTimeout(() => setToast(''), 2400)
    } catch (err) {
      console.error(err)
      setToast(t(lang, 'shareFailed'))
      setTimeout(() => setToast(''), 2800)
    } finally {
      shareBusyRef.current = false
    }
  }

  const total = pointsRef.current.length || pieceCount
  const progress = total ? solvedCount / total : 0
  const pieceColors = ['#456D22', '#FDBB02', '#F96441', '#3B5E95']

  const displaySec = finishSec ?? (started ? elapsedSec : 0)

  return (
    <div className="game-root">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={onUpload}
      />

      <div className="game-stage">
        <div className="board-column">
          <div className="board-wrap" ref={wrapRef}>
            <div
              className="board-frame"
              ref={frameRef}
              style={
                boardSize > 0
                  ? { width: boardSize, height: boardSize }
                  : undefined
              }
            >
              <canvas
                ref={canvasRef}
                className="board-canvas"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              />
              {!started && !completed && !autoplaying && (
                <div className="start-overlay">
                  <button type="button" className="start-btn" onClick={onStart}>
                    <Icon name="play" size={20} />
                    <span>{t(lang, 'start')}</span>
                  </button>
                </div>
              )}
              {completed && !autoplaying && (
                <div className="complete-overlay">
                  <div className="complete-card celebrate-banner">
                    <div className="complete-badge">
                      <Icon name="check" size={28} />
                    </div>
                    <p className="complete-time">
                      {t(lang, 'timeLabel')}: {displaySec}
                      {t(lang, 'secondsShort')}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="progress-under" style={{ width: boardSize || undefined }}>
            {autoplaying ? (
              <>
                <span className="progress-count">
                  {Math.round(autoProgress * (AUTOPLAY_MS / 1000))}
                  {t(lang, 'secondsShort')}
                </span>
                <input
                  type="range"
                  className="auto-slider"
                  min={0}
                  max={1}
                  step={0.001}
                  value={autoProgress}
                  aria-label={t(lang, 'autoplay')}
                  onInput={onAutoSliderInput}
                  onChange={onAutoSliderInput}
                  onPointerUp={onAutoSliderCommit}
                  onPointerCancel={onAutoSliderCommit}
                  onBlur={onAutoSliderCommit}
                />
                <span className="progress-time">
                  {AUTOPLAY_MS / 1000}
                  {t(lang, 'secondsShort')}
                </span>
              </>
            ) : (
              <>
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
                {started && (
                  <span className="progress-time">
                    {displaySec}
                    {t(lang, 'secondsShort')}
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        <aside className="side-rail" aria-label="controls">
          <div className="side-controls">
            <button
              type="button"
              className={`target-card ${targetOpen ? 'is-open' : ''}`}
              onClick={() => setTargetOpen((v) => !v)}
              aria-pressed={targetOpen}
              title={targetOpen ? t(lang, 'hideTarget') : t(lang, 'revealTarget')}
            >
              {targetOpen ? (
                <img src={imageSrc} alt="" className="target-img" draggable={false} />
              ) : (
                <span className="target-veil">
                  <span className="target-label">{t(lang, 'target')}</span>
                </span>
              )}
            </button>

            <div className="side-row piece-group" role="group" aria-label={t(lang, 'pieces')}>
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
                      background: active ? pieceColors[i] : '#FAF8F2',
                      color: active ? '#FAF8F2' : '#1A2228',
                    }}
                  >
                    {n}
                  </button>
                )
              })}
            </div>

            <div className="side-row side-row-mid">
              <button
                type="button"
                className="icon-btn"
                aria-pressed={seedMode > 0}
                aria-label={t(lang, 'showSeeds')}
                title={t(lang, 'showSeeds')}
                onClick={cycleSeedMode}
                disabled={autoplaying}
                style={{
                  background:
                    seedMode === 0
                      ? '#FAF8F2'
                      : seedMode === 1
                        ? '#FFFFFF'
                        : '#1A2228',
                  color: seedMode === 2 ? '#FAF8F2' : '#1A2228',
                  boxShadow:
                    seedMode === 1
                      ? 'inset 0 0 0 1.5px #1A2228'
                      : undefined,
                }}
              >
                <Icon name="seed" size={24} />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-pressed={showBorders}
                aria-label={t(lang, 'showBorders')}
                title={t(lang, 'showBorders')}
                onClick={() => setShowBorders((v) => !v)}
                disabled={autoplaying}
                style={{
                  background: showBorders ? '#456D22' : '#FAF8F2',
                  color: showBorders ? '#FAF8F2' : '#1A2228',
                }}
              >
                <Icon name="borders" size={24} />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label={t(lang, 'autoplay')}
                title={t(lang, 'autoplay')}
                onClick={onAutoplay}
                disabled={started || autoplaying}
                aria-pressed={autoplaying}
                style={{
                  background: autoplaying ? '#3B5E95' : '#FAF8F2',
                  color: autoplaying ? '#FAF8F2' : '#3B5E95',
                }}
              >
                <Icon name="play" size={24} />
              </button>
            </div>

            <div className="side-row">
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
                style={{ background: '#FAF8F2', color: '#FDBB02' }}
              >
                <Icon name="share" />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label={t(lang, 'shuffle')}
                title={t(lang, 'shuffle')}
                onClick={shuffle}
                style={{ background: '#F96441', color: '#FAF8F2' }}
              >
                <Icon name="shuffle" />
              </button>
            </div>
          </div>
        </aside>
      </div>

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
