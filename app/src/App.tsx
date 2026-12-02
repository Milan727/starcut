import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import JellyRadio from './components/JellyRadio'
import { ColourDots, Slider } from './components/controls'
import { JELLY_THEME } from './lib/jelly'
import { Icon } from './components/icons'
import { CropSheet, FrameSheet, LookSheet, PaperSheet, PaperSwatch, TextSheet } from './components/sheets'
import {
  DEFAULT_CROP, DEFAULT_DESIGN, FONTS, composeCard, cropPhoto, fontCss, layoutColumns, layoutRows, paperPanel, shadowWord,
  type Crop, type Design, type Layout,
} from './lib/card'
import { fileStem, loadPhoto } from './lib/load'
import { DEFAULT_LOOK, PRESETS, applyLook, type Look } from './lib/look'
import { FRAME_COLOURS, PAPER_COLOURS, TEXT_COLOURS, nameOf } from './lib/palette'
import { PAPERS, onPaperTextures } from './lib/paper'
import { DEFAULT_PLACEMENT, FRAME_BY_KEY, FRAME_FONTS } from './lib/patterns'
import { DEFAULT_PUZZLE, GRIDS, composePuzzle, drawPuzzle, isSolved, positionAt, shuffleTiles, slotRect, solvedOrder, swapTiles, type Puzzle, type TileMotion } from './lib/puzzle'

type SheetName = 'frame' | 'paper' | 'text' | 'look' | 'crop' | null
type Theme = 'paper' | 'white' | 'blue'
type Mode = 'card' | 'puzzle'

const THEME_COLOUR: Record<Theme, string> = { paper: '#efebe4', white: '#ffffff', blue: '#171184' }

const PREVIEW_EDGE = 1300
const EXPORT_EDGE = 3000
/** Length of the puzzle's swap / drop animation, ms. */
const SWAP_MS = 220
/** How close (in units of the panel's short side) a dragged pattern must come to the centre to snap onto it. */
const CENTRE_SNAP = 0.02
const STORAGE_KEY = 'starcut:v2'

const LAYOUTS: { value: Layout; label: string }[] = [
  { value: 'top', label: 'top' },
  { value: 'below', label: 'below' },
  { value: 'left', label: 'left' },
  { value: 'right', label: 'right' },
  { value: 'nopaper', label: 'no paper' },
]
const SPARKLES: [string, number, number, number][] = [
  ['✦', 12, 12, 30], ['✧', 26, 22, 18], ['★', 40, 9, 22], ['✦', 58, 18, 16], ['✧', 72, 8, 26], ['✦', 86, 20, 34],
  ['★', 18, 74, 18], ['✧', 82, 70, 22], ['✦', 64, 84, 14], ['✧', 34, 86, 24],
]
const QUICK_COLOURS = FRAME_COLOURS.filter((s) => ['#ffffff', '#f4df94', '#f1bcd3', '#151515'].includes(s.hex))
/** Blank-tile colours; 'none' shows every tile. */
const BLANK_COLOURS = FRAME_COLOURS.filter((s) => ['none', '#ffffff', '#f4df94', '#f1bcd3', '#a8cdf3', '#151515'].includes(s.hex))

type PuzzleSettings = Omit<Puzzle, 'order'>
interface Saved { design: Design; look: Look; aspect: Crop['aspect']; theme: Theme; mode: Mode; puzzle: PuzzleSettings }

function loadSaved(): Saved {
  const fallback: Saved = { design: DEFAULT_DESIGN, look: DEFAULT_LOOK, aspect: DEFAULT_CROP.aspect, theme: 'paper', mode: 'card', puzzle: DEFAULT_PUZZLE }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const saved = JSON.parse(raw) as Partial<Saved>
    const design = { ...DEFAULT_DESIGN, ...saved.design, caption: { ...DEFAULT_DESIGN.caption, ...saved.design?.caption } }
    if (!FRAME_BY_KEY[design.frame]) design.frame = DEFAULT_DESIGN.frame
    if (typeof design.words !== 'string') design.words = ''
    if (!FONTS.some((f) => f.key === design.caption.font)) design.caption.font = DEFAULT_DESIGN.caption.font
    const grid = GRIDS.find((g) => g.cols === saved.puzzle?.cols && g.rows === saved.puzzle?.rows) ?? DEFAULT_PUZZLE
    const puzzle = { cols: grid.cols, rows: grid.rows, blank: typeof saved.puzzle?.blank === 'string' ? saved.puzzle.blank : DEFAULT_PUZZLE.blank }
    return {
      design, look: { ...DEFAULT_LOOK, ...saved.look }, aspect: saved.aspect ?? fallback.aspect,
      theme: saved.theme && saved.theme in THEME_COLOUR ? saved.theme : 'paper', mode: saved.mode === 'puzzle' ? 'puzzle' : 'card', puzzle,
    }
  } catch {
    return fallback
  }
}

export default function App() {
  const [saved] = useState(loadSaved)
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null)
  const [stem, setStem] = useState('photo')
  const [design, setDesign] = useState<Design>(saved.design)
  const [look, setLook] = useState<Look>(saved.look)
  const [crop, setCrop] = useState<Crop>({ ...DEFAULT_CROP, aspect: saved.aspect })
  const [theme, setTheme] = useState<Theme>(saved.theme)
  const [sheet, setSheet] = useState<SheetName>(null)
  const [realign, setRealign] = useState(false)
  const [status, setStatus] = useState<{ kind: 'idle' | 'loading' | 'saving' } | { kind: 'error'; message: string }>({ kind: 'idle' })
  const [fontsReady, setFontsReady] = useState(0)
  const [texturesReady, setTexturesReady] = useState(0)
  const [mode, setMode] = useState<Mode>(saved.mode)
  const [puzzle, setPuzzle] = useState<Puzzle>(() => ({ ...saved.puzzle, order: solvedOrder(saved.puzzle) }))
  /** Puzzle position picked first; the next tap swaps with it. */
  const [picked, setPicked] = useState<number | null>(null)

  const fileRef = useRef<HTMLInputElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const cropCache = useRef<{ photo: HTMLCanvasElement; key: string; canvas: HTMLCanvasElement } | null>(null)
  const lookCache = useRef<{ source: HTMLCanvasElement; key: string; canvas: HTMLCanvasElement } | null>(null)

  const patch = useCallback((p: Partial<Design>) => setDesign((d) => ({ ...d, ...p })), [])
  const closeSheet = useCallback(() => setSheet(null), [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOUR[theme])
  }, [theme])

  useEffect(() => {
    const { cols, rows, blank } = puzzle
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ design, look, aspect: crop.aspect, theme, mode, puzzle: { cols, rows, blank } })) } catch { /* storage unavailable */ }
  }, [design, look, crop.aspect, theme, mode, puzzle])

  // Scanned papers load on first use; repaint the card and thumbnails when one arrives.
  useEffect(() => onPaperTextures(() => setTexturesReady((n) => n + 1)), [])

  // Canvas text only uses a web font once it has loaded; repaint when it has.
  useEffect(() => {
    document.fonts.load(fontCss(design.caption.font, 40)).then(() => setFontsReady((n) => n + 1)).catch(() => {})
  }, [design.caption.font])
  useEffect(() => {
    Promise.all(FRAME_FONTS.map((css) => document.fonts.load(css.replace('1px', '40px'), 'Aa'))).then(() => setFontsReady((n) => n + 1)).catch(() => {})
  }, [])

  const openFile = useCallback(async (file: File | undefined | null) => {
    if (!file) return
    setStatus({ kind: 'loading' })
    try {
      const canvas = await loadPhoto(file)
      setPhoto(canvas)
      setStem(fileStem(file))
      setCrop((c) => ({ ...c, zoom: 1, x: 0.5, y: 0.5, flip: false }))
      patch({ place: DEFAULT_PLACEMENT })
      setPuzzle((p) => ({ ...p, order: solvedOrder(p) }))
      setPicked(null)
      setStatus({ kind: 'idle' })
    } catch (error) {
      console.error(error)
      setStatus({ kind: 'error', message: "That file couldn't be opened. Try a JPEG, PNG, WebP or HEIC photo." })
    }
  }, [patch])

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const file = [...(event.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
      if (file) openFile(file)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [openFile])

  const graded = useCallback((maxEdge: number) => {
    if (!photo) return null
    const cropKey = `${maxEdge}:${JSON.stringify(crop)}`
    if (cropCache.current?.photo !== photo || cropCache.current.key !== cropKey) {
      cropCache.current = { photo, key: cropKey, canvas: cropPhoto(photo, crop, maxEdge) }
    }
    const cropped = cropCache.current.canvas
    const lookKey = JSON.stringify(look)
    if (lookCache.current?.source !== cropped || lookCache.current.key !== lookKey) {
      lookCache.current = { source: cropped, key: lookKey, canvas: applyLook(cropped, look) }
    }
    return lookCache.current.canvas
  }, [photo, crop, look])

  /** What the editor makes from a graded photo: the cut-out card, or the slider puzzle. */
  const render = useCallback(
    (source: HTMLCanvasElement) => (mode === 'puzzle' ? composePuzzle(source, puzzle) : composeCard(source, design)),
    [mode, puzzle, design],
  )

  // ---- Puzzle drag & swap animation. Drawn straight onto the preview canvas each frame, outside React. ----
  const puzzleRef = useRef(puzzle)
  const pickedRef = useRef(picked)
  useLayoutEffect(() => { puzzleRef.current = puzzle; pickedRef.current = picked }, [puzzle, picked])
  const dragRef = useRef<{ id: number; pos: number; x: number; y: number; grabX: number; grabY: number; downX: number; downY: number; active: boolean } | null>(null)
  const animRef = useRef<{ start: number; moves: { pos: number; fromX: number; fromY: number }[] } | null>(null)

  const paintPuzzle = useCallback(() => {
    const source = graded(PREVIEW_EDGE)
    const target = canvasRef.current
    if (!source || !target) return
    if (target.width !== source.width || target.height !== source.height) { target.width = source.width; target.height = source.height }
    const g = target.getContext('2d')
    if (!g) return
    const pz = puzzleRef.current
    const moving: TileMotion[] = []
    let selected = pickedRef.current
    const drag = dragRef.current
    if (drag?.active) {
      moving.push({ pos: drag.pos, x: drag.x - drag.grabX, y: drag.y - drag.grabY, lifted: true })
      selected = positionAt(pz, drag.x / source.width, drag.y / source.height)
      if (selected === drag.pos) selected = null
    }
    const anim = animRef.current
    if (anim) {
      const t = Math.min(1, (performance.now() - anim.start) / SWAP_MS)
      const ease = 1 - (1 - t) ** 3
      for (const m of anim.moves) {
        const to = slotRect(pz, m.pos, source.width, source.height)
        moving.push({ pos: m.pos, x: m.fromX + (to.x - m.fromX) * ease, y: m.fromY + (to.y - m.fromY) * ease })
      }
    }
    drawPuzzle(g, source, pz, { selected, moving })
  }, [graded])

  /** Glides tiles from where they are now into their (new) slots. */
  const animate = useCallback((moves: { pos: number; fromX: number; fromY: number }[]) => {
    animRef.current = { start: performance.now(), moves }
    const tick = () => {
      const anim = animRef.current
      if (!anim) return
      if (performance.now() - anim.start >= SWAP_MS) animRef.current = null
      paintPuzzle()
      if (animRef.current) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }, [paintPuzzle])

  /** Swaps two positions and animates both tiles crossing over (or the dropped one landing from `from`). */
  const swapAnimated = useCallback((a: number, b: number, from?: { x: number; y: number }) => {
    const source = graded(PREVIEW_EDGE)
    if (!source) return
    const ra = slotRect(puzzleRef.current, a, source.width, source.height)
    const rb = slotRect(puzzleRef.current, b, source.width, source.height)
    const next = { ...puzzleRef.current, order: swapTiles(puzzleRef.current.order, a, b) }
    puzzleRef.current = next
    setPuzzle(next)
    // After the swap the tile from `a` sits at `b`, and the one from `b` at `a`.
    animate([{ pos: b, fromX: from?.x ?? ra.x, fromY: from?.y ?? ra.y }, { pos: a, fromX: rb.x, fromY: rb.y }])
  }, [graded, animate])

  useEffect(() => {
    if (!photo) return
    const id = requestAnimationFrame(() => {
      if (mode === 'puzzle') { paintPuzzle(); return }
      const source = graded(PREVIEW_EDGE)
      const target = canvasRef.current
      if (!source || !target) return
      const card = render(source)
      target.width = card.width
      target.height = card.height
      target.getContext('2d')?.drawImage(card, 0, 0)
    })
    return () => cancelAnimationFrame(id)
  }, [photo, graded, render, mode, paintPuzzle, picked, fontsReady, texturesReady])

  // Small graded copy for frame thumbnails and the frame row's preview.
  const thumbSource = useMemo(() => (photo ? applyLook(cropPhoto(photo, crop, 360), look) : null), [photo, crop, look])
  const thumbVersion = useMemo(() => JSON.stringify([crop, look, texturesReady, fontsReady]), [crop, look, texturesReady, fontsReady])
  // The whole card, small, shown inside the edit sheets so changes are visible as you make them.
  const livePreview = thumbSource && <LiveCard source={thumbSource} render={render} version={thumbVersion} />

  const save = useCallback(async (how: 'download' | 'share', type: 'image/jpeg' | 'image/png' = 'image/jpeg') => {
    setStatus({ kind: 'saving' })
    await new Promise((resolve) => setTimeout(resolve, 30))
    try {
      cropCache.current = null
      lookCache.current = null
      const source = graded(EXPORT_EDGE)
      if (!source) return
      const card = render(source)
      const blob = await new Promise<Blob | null>((resolve) => card.toBlob(resolve, type, 0.93))
      if (!blob) throw new Error('encode failed')
      const name = `${stem}-${mode === 'puzzle' ? 'puzzle' : design.frame}.${type === 'image/png' ? 'png' : 'jpg'}`
      const file = new File([blob], name, { type })
      if (how === 'share' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] }).catch((error: unknown) => { if ((error as DOMException)?.name !== 'AbortError') throw error })
      } else {
        const url = URL.createObjectURL(blob)
        const link = Object.assign(document.createElement('a'), { href: url, download: name })
        document.body.append(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 30_000)
      }
      setStatus({ kind: 'idle' })
    } catch (error) {
      console.error(error)
      setStatus({ kind: 'error', message: 'Saving failed. Try again, or save as PNG.' })
    } finally {
      cropCache.current = null
      lookCache.current = null
    }
  }, [graded, render, mode, design.frame, stem])

  // Puzzle: drag a tile onto another to swap them, or tap one and then the other.
  const canvasPoint = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const el = event.currentTarget
    const rect = el.getBoundingClientRect()
    return { x: ((event.clientX - rect.left) / rect.width) * el.width, y: ((event.clientY - rect.top) / rect.height) * el.height, scale: el.width / rect.width }
  }
  const onPuzzleDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current || !event.isPrimary) return
    const el = event.currentTarget
    const pt = canvasPoint(event)
    const pos = positionAt(puzzleRef.current, pt.x / el.width, pt.y / el.height)
    const slot = slotRect(puzzleRef.current, pos, el.width, el.height)
    try { el.setPointerCapture(event.pointerId) } catch { /* pointer already gone */ }
    dragRef.current = { id: event.pointerId, pos, x: pt.x, y: pt.y, grabX: pt.x - slot.x, grabY: pt.y - slot.y, downX: event.clientX, downY: event.clientY, active: false }
  }
  const onPuzzleMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current
    if (!drag || drag.id !== event.pointerId) return
    const pt = canvasPoint(event)
    drag.x = pt.x
    drag.y = pt.y
    if (!drag.active && Math.hypot(event.clientX - drag.downX, event.clientY - drag.downY) > 6) {
      drag.active = true
      animRef.current = null
      setPicked(null)
      pickedRef.current = null
    }
    if (drag.active) paintPuzzle()
  }
  const onPuzzleUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current
    if (!drag || drag.id !== event.pointerId) return
    dragRef.current = null
    const el = event.currentTarget
    if (event.type === 'pointercancel') { paintPuzzle(); return }
    if (drag.active) {
      // Drop: the tile lands where the pointer is; the tile there slides back to the empty slot.
      const target = positionAt(puzzleRef.current, drag.x / el.width, drag.y / el.height)
      const from = { x: drag.x - drag.grabX, y: drag.y - drag.grabY }
      if (target === drag.pos) animate([{ pos: drag.pos, fromX: from.x, fromY: from.y }])
      else swapAnimated(drag.pos, target, from)
      return
    }
    // Tap: the first picks a tile, the second swaps with it.
    if (picked === null) { setPicked(drag.pos); return }
    setPicked(null)
    if (picked !== drag.pos) swapAnimated(picked, drag.pos)
  }
  const setGrid = (cols: number, rows: number) => { setPuzzle((p) => ({ ...p, cols, rows, order: solvedOrder({ cols, rows }) })); setPicked(null) }
  const shuffle = () => { setPuzzle((p) => ({ ...p, order: shuffleTiles(p) })); setPicked(null) }
  const resetTiles = () => { setPuzzle((p) => ({ ...p, order: solvedOrder(p) })); setPicked(null) }
  const switchMode = (next: Mode) => { setMode(next); setRealign(false); setPicked(null) }

  // Realign: drag the pattern over the photo; pinch or scroll to resize it.
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ place: Design['place']; x: number; y: number; dist: number } | null>(null)
  const panelUnit = (el: HTMLElement) => {
    const rect = el.getBoundingClientRect()
    return Math.min(rect.width / layoutColumns(design.layout), rect.height / layoutRows(design.layout))
  }
  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!realign) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const pts = [...pointers.current.values()]
    const dist = pts.length === 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0
    gesture.current = { place: design.place, x: event.clientX, y: event.clientY, dist }
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const start = gesture.current
    if (!start || !pointers.current.has(event.pointerId)) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const pts = [...pointers.current.values()]
    if (pts.length === 2 && start.dist) {
      const scale = Math.min(2.5, Math.max(0.35, start.place.scale * (Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) / start.dist)))
      patch({ place: { ...start.place, scale: Math.abs(scale - 1) < 0.04 ? 1 : scale } })
    } else if (pts.length === 1) {
      const unit = panelUnit(event.currentTarget)
      const x = start.place.x + (event.clientX - start.x) / unit
      const y = start.place.y + (event.clientY - start.y) / unit
      // Magnetic centre: within a hair of it, snap exactly onto it.
      patch({ place: { ...start.place, x: Math.abs(x) < CENTRE_SNAP ? 0 : x, y: Math.abs(y) < CENTRE_SNAP ? 0 : y } })
    }
  }
  const onPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    pointers.current.delete(event.pointerId)
    gesture.current = null
  }
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !realign) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      setDesign((d) => ({ ...d, place: { ...d.place, scale: Math.min(2.5, Math.max(0.35, d.place.scale * Math.exp(-event.deltaY * 0.0015))) } }))
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [realign, photo])

  const busy = status.kind === 'loading' || status.kind === 'saving'
  const nextLayout = LAYOUTS[(LAYOUTS.findIndex((l) => l.value === design.layout) + 1) % LAYOUTS.length]
  const frame = FRAME_BY_KEY[design.frame]
  const moved = design.place.x !== 0 || design.place.y !== 0 || design.place.scale !== 1

  return (
    <div className="app" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); openFile(e.dataTransfer.files[0]) }}>
      <input ref={fileRef} type="file" accept="image/*,.heic,.heif" hidden onChange={(e) => { openFile(e.target.files?.[0]); e.target.value = '' }} />

      <header className="topbar">
        {photo ? (
          <button type="button" className="icon-btn" aria-label="Choose another photo" onClick={() => fileRef.current?.click()}>{Icon.back}</button>
        ) : <span className="icon-btn" aria-hidden="true" />}
        <h1 className="wordmark" aria-label="starcut">
          <span aria-hidden="true">✦</span>starcut<span aria-hidden="true">✧</span>
        </h1>
        <span className="icon-btn" aria-hidden="true" />
      </header>

      {!photo ? (
        <main className="landing">
          <p className="tagline">Star-scatter &amp; polka-dot photo cards, cut in one tap.</p>
          <div className="landing-card">
            <div className="landing-art" aria-hidden="true">
              {SPARKLES.map(([glyph, left, top, size], i) => (
                <span key={i} style={{ left: `${left}%`, top: `${top}%`, fontSize: size, animationDelay: `${i * -0.45}s` }}>{glyph}</span>
              ))}
            </div>
            <button type="button" className="pill pill-pink pill-big" onClick={() => fileRef.current?.click()} disabled={busy}>
              {status.kind === 'loading' ? 'opening…' : 'choose a photo'}
            </button>
            <p className="landing-hint">or drop / paste one here · JPEG, PNG, WebP, HEIC</p>
          </div>
          <p className="fine">Your photos stay on this device.</p>
        </main>
      ) : (
        <main className={`editor editor-${mode}`}>
          <div className="mode-switch">
            <JellyRadio
              {...JELLY_THEME}
              role="tablist"
              ariaLabel="What to make"
              className="jelly-app jelly-pills"
              size="lg"
              items={[{ value: 'card', label: 'cut-out card' }, { value: 'puzzle', label: 'slider puzzle' }]}
              value={mode}
              onChange={(m) => switchMode(m as Mode)}
              radius={999}
              swell={0.12}
              barge={4}
            />
          </div>
          <div className={`preview-wrap${realign ? ' is-realigning' : ''}${mode === 'puzzle' ? ' is-puzzle' : ''}`}>
            <canvas
              ref={canvasRef}
              className="preview"
              aria-label={mode === 'puzzle' ? `Slider puzzle, ${puzzle.cols} by ${puzzle.rows}. Drag a tile onto another, or tap two tiles, to swap them.` : `${frame?.name ?? 'Frame'} card preview`}
              onPointerDown={mode === 'puzzle' ? onPuzzleDown : onPointerDown}
              onPointerMove={mode === 'puzzle' ? onPuzzleMove : onPointerMove}
              onPointerUp={mode === 'puzzle' ? onPuzzleUp : onPointerUp}
              onPointerCancel={mode === 'puzzle' ? onPuzzleUp : onPointerUp}
            />
            {realign && <p className="preview-hint">drag to move · pinch or scroll to resize</p>}
            {mode === 'card' && moved && (
              <button type="button" className="pill recenter" onClick={() => patch({ place: DEFAULT_PLACEMENT })} aria-label="Reset the pattern to its original centre and size">
                reset position
              </button>
            )}
          </div>
          <p className="frame-caption">
            {mode === 'card' ? frame?.name : picked !== null ? 'now tap the tile to swap with' : isSolved(puzzle.order) ? 'solved · tap shuffle to scramble' : 'drag a tile onto another to swap · or tap two'}
          </p>

          {mode === 'puzzle' ? (
            <>
              <section className="controls" aria-label="Puzzle controls">
                <div className="controls-row">
                  <button type="button" className="round" aria-label="Save" onClick={() => save('download')} disabled={busy}>{Icon.download}</button>
                  <button type="button" className="pill pill-pink pill-wide" onClick={shuffle}>shuffle</button>
                  <button type="button" className="pill pill-solid" onClick={resetTiles} disabled={isSolved(puzzle.order)}>reset tiles</button>
                </div>
                <div className="controls-row">
                  <span className="side-label">flip</span>
                  <button type="button" className="round round-lg" aria-label="Flip photo" aria-pressed={crop.flip} onClick={() => setCrop((c) => ({ ...c, flip: !c.flip }))}>{Icon.flip}</button>
                  <button type="button" className="pill pill-solid pill-wide pill-tall" onClick={() => setSheet('crop')}>crop</button>
                </div>
              </section>
              <section className="card" aria-label="Puzzle settings">
                <div className="card-section">
                  <p className="eyebrow">Grid</p>
                  <div className="pills-wrap" role="radiogroup" aria-label="Grid size">
                    {GRIDS.map((g) => (
                      <button key={`${g.cols}x${g.rows}`} type="button" role="radio" aria-checked={puzzle.cols === g.cols && puzzle.rows === g.rows} className="pill pill-outline" onClick={() => setGrid(g.cols, g.rows)}>
                        {g.cols} × {g.rows}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="card-section">
                  <p className="eyebrow">Blank tile</p>
                  <ColourDots label="Blank tile colour" swatches={BLANK_COLOURS} value={puzzle.blank} onChange={(blank) => setPuzzle((p) => ({ ...p, blank }))} />
                </div>
                <Row eyebrow="Film look" title={PRESETS[look.preset].label} sub={look.preset === 'none' ? 'untouched' : `${look.strength}% strength`} onClick={() => setSheet('look')}
                  art={<span className="look-art" style={{ background: PRESETS[look.preset].chip }} />} />
                <div className="card-actions">
                  <button type="button" className="pill pill-outline" onClick={() => save('download', 'image/png')} disabled={busy}>save PNG</button>
                  {'canShare' in navigator && <button type="button" className="pill pill-outline" onClick={() => save('share')} disabled={busy}>share</button>}
                  <button type="button" className="pill pill-pink" onClick={() => save('download')} disabled={busy}>{status.kind === 'saving' ? 'saving…' : 'save photo'}</button>
                </div>
              </section>
            </>
          ) : (<>
          <section className="controls" aria-label="Quick controls">
            <div className="controls-row">
              <button type="button" className="round round-xl round-solid" aria-label="Choose a frame" onClick={() => setSheet('frame')}>{Icon.star}</button>
              <button type="button" className="round" aria-label="Save" onClick={() => save('download')} disabled={busy}>{Icon.download}</button>
              <button type="button" className="pill pill-solid pill-wide" onClick={() => setSheet('crop')}>crop</button>
              <JellyRadio
                {...JELLY_THEME}
                chipColor="transparent"
                activeColor="var(--solid-bg)"
                activeTextColor="var(--solid-ink)"
                ariaLabel="Pattern style"
                className="jelly-app jelly-round variants"
                size="lg"
                gap={6}
                items={[0, 1, 2].map((v) => ({ value: String(v), label: String(v + 1), title: `Style ${v + 1}` }))}
                value={String(design.variant)}
                onChange={(v) => patch({ variant: Number(v) })}
                swell={0.18}
                barge={3}
              />
            </div>
            <div className="controls-row">
              <span className="side-label">flip</span>
              <button type="button" className="round round-lg" aria-label="Flip photo" aria-pressed={crop.flip} onClick={() => setCrop((c) => ({ ...c, flip: !c.flip }))}>{Icon.flip}</button>
              <button type="button" className="pill pill-solid pill-wide pill-tall" aria-label={`Layout: ${design.layout}. Switch to ${nextLayout.label}`} onClick={() => patch({ layout: nextLayout.value })}>
                {realign ? 'drag to realign' : LAYOUTS.find((l) => l.value === design.layout)?.label}
              </button>
              <button type="button" className="round round-lg" aria-label="Realign pattern" aria-pressed={realign} onClick={() => setRealign((r) => !r)}>{Icon.realign}</button>
              <span className="side-label">realign</span>
            </div>
            <ColourDots label="Frame colour" swatches={QUICK_COLOURS} value={design.frameColor} onChange={(frameColor) => patch({ frameColor })} />
          </section>

          <section className="card" aria-label="Card settings">
            <Row eyebrow="Frame" title={frame?.name ?? ''} sub={nameOf(FRAME_COLOURS, design.frameColor)} onClick={() => setSheet('frame')}
              art={thumbSource && <FrameRowArt source={thumbSource} design={design} version={thumbVersion} />} dot={design.frameColor} />
            <Row eyebrow="Paper" title={PAPERS.find((p) => p.kind === design.paper)?.name ?? ''} sub={nameOf(PAPER_COLOURS, design.paperColor)} onClick={() => setSheet('paper')}
              art={<PaperSwatch kind={design.paper} colour={design.paperColor} ready={texturesReady} />} dot={design.paperColor} />
            <Row eyebrow="Text style" title={design.caption.text ? `“${design.caption.text}”` : 'Add words'} sub={`${nameOf(TEXT_COLOURS, design.caption.color)} · ${FONTS.find((f) => f.key === design.caption.font)?.name ?? ''} · ${design.caption.size}%`} onClick={() => setSheet('text')}
              art={<span className="aa" style={{ font: fontCss(design.caption.font, 34), color: design.caption.color }}>Aa</span>} dot={design.caption.color} />
            <Row eyebrow="Film look" title={PRESETS[look.preset].label} sub={look.preset === 'none' ? 'untouched' : `${look.strength}% strength`} onClick={() => setSheet('look')}
              art={<span className="look-art" style={{ background: PRESETS[look.preset].chip }} />} />

            <div className="card-section">
              <p className="eyebrow">Layout</p>
              <div className="layouts" role="radiogroup" aria-label="Layout">
                {LAYOUTS.map((l) => (
                  <button key={l.value} type="button" role="radio" aria-checked={design.layout === l.value} className={`layout layout-${l.value}`} onClick={() => patch({ layout: l.value })}>
                    <span className="layout-icon" aria-hidden="true"><i className="p" /><i className="v" /></span>
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="card-section">
              <Slider label="Shadow" value={design.shadow} min={0} max={100} reset={35} readout={shadowWord(design.shadow)} ends={['flat', 'deep']} onChange={(shadow) => patch({ shadow })} />
            </div>
            <div className="card-actions">
              <button type="button" className="pill pill-outline" onClick={() => save('download', 'image/png')} disabled={busy}>save PNG</button>
              {'canShare' in navigator && <button type="button" className="pill pill-outline" onClick={() => save('share')} disabled={busy}>share</button>}
              <button type="button" className="pill pill-pink" onClick={() => save('download')} disabled={busy}>{status.kind === 'saving' ? 'saving…' : 'save photo'}</button>
            </div>
          </section>
          </>)}
          <p className="fine">Your photos stay on this device.</p>
        </main>
      )}

      {status.kind === 'error' && <p className="toast" role="alert" onClick={() => setStatus({ kind: 'idle' })}>{status.message}</p>}

      <div className="theme-picker" role="group" aria-label="Colour theme">
        {(['paper', 'white', 'blue'] as const).map((t) => (
          <button key={t} type="button" className={`theme-orb theme-orb-${t}`} aria-label={`${t[0].toUpperCase()}${t.slice(1)} theme`} title={`${t} theme`} aria-pressed={theme === t} onClick={() => setTheme(t)} />
        ))}
      </div>

      <FrameSheet open={sheet === 'frame'} onClose={closeSheet} source={thumbSource} sourceVersion={thumbVersion} design={design} onChange={patch} preview={livePreview} />
      <PaperSheet open={sheet === 'paper'} onClose={closeSheet} design={design} onChange={patch} ready={texturesReady} preview={livePreview} />
      <TextSheet open={sheet === 'text'} onClose={closeSheet} caption={design.caption} onChange={(caption) => patch({ caption })} preview={livePreview} />
      <LookSheet open={sheet === 'look'} onClose={closeSheet} look={look} onChange={setLook} preview={livePreview} />
      <CropSheet open={sheet === 'crop'} onClose={closeSheet} photo={photo} crop={crop} onChange={setCrop} />
    </div>
  )
}

function Row({ eyebrow, title, sub, art, dot, onClick }: { eyebrow: string; title: string; sub: string; art: ReactNode; dot?: string; onClick: () => void }) {
  return (
    <button type="button" className="row" onClick={onClick}>
      <span className="row-art">
        {art}
        {dot && <span className={`row-dot${dot === 'none' ? ' dot-none' : ''}`} style={dot === 'none' ? undefined : { background: dot }} />}
      </span>
      <span className="row-text">
        <span className="eyebrow">{eyebrow}</span>
        <span className="row-title">{title}</span>
        <span className="row-sub">{sub}</span>
      </span>
      <span className="row-chev" aria-hidden="true">{Icon.chevron}</span>
    </button>
  )
}

/** The finished card, redrawn on the next frame after any change (sliders fire fast, so only the latest draws). */
function LiveCard({ source, render, version }: { source: HTMLCanvasElement; render: (source: HTMLCanvasElement) => HTMLCanvasElement; version: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const target = ref.current
      if (!target) return
      const card = render(source)
      target.width = card.width
      target.height = card.height
      target.getContext('2d')?.drawImage(card, 0, 0)
    })
    return () => cancelAnimationFrame(id)
  }, [source, render, version])
  return <canvas ref={ref} className="sheet-preview-canvas" aria-label="Live preview" />
}

function FrameRowArt({ source, design, version }: { source: HTMLCanvasElement; design: Design; version: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { frame, variant, words, paper, paperColor } = design
  useEffect(() => {
    const target = ref.current
    if (!target) return
    const art = paperPanel(source, { frame, variant, words, place: DEFAULT_PLACEMENT, paper, paperColor, shadow: 25 })
    target.width = art.width
    target.height = art.height
    target.getContext('2d')?.drawImage(art, 0, 0)
  }, [source, frame, variant, words, paper, paperColor, version])
  return <canvas ref={ref} className="thumb-canvas" />
}
