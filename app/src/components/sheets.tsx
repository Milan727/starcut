import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { FONTS, FONT_GROUPS, cropRect, fontCss, paperPanel, type Aspect, type Crop, type Design } from '../lib/card'
import { DEFAULT_LOOK, PRESETS, type Look, type PresetId } from '../lib/look'
import { FRAME_COLOURS, PAPER_COLOURS, TEXT_COLOURS } from '../lib/palette'
import { PAPERS, paperSheet, type PaperKind } from '../lib/paper'
import { CATEGORIES, DEFAULT_PLACEMENT, FRAMES, MAX_WORDS_LENGTH, MAX_WORD_LINES, SLANG, type Category } from '../lib/patterns'
import JellyRadio from './JellyRadio'
import { JELLY_THEME } from '../lib/jelly'
import { ColourDots, ScrollRow, Sheet, Slider } from './controls'
import { Icon } from './icons'

/** Draws `paint()`'s canvas into a visible canvas, a beat later so a grid of them doesn't block a tap. */
function Thumb({ paint, art: artKey, delay = 0, label }: { paint: () => HTMLCanvasElement; art: string; delay?: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const painter = useRef(paint)
  // Declared first so the draw below always sees the latest painter.
  useEffect(() => { painter.current = paint })
  useEffect(() => {
    const id = setTimeout(() => {
      const target = ref.current
      if (!target) return
      const art = painter.current()
      target.width = art.width
      target.height = art.height
      target.getContext('2d')?.drawImage(art, 0, 0)
    }, delay)
    return () => clearTimeout(id)
  }, [artKey, delay])
  return <canvas ref={ref} className="thumb-canvas" aria-label={label} />
}

interface FrameSheetProps {
  open: boolean
  onClose: () => void
  source: HTMLCanvasElement | null
  /** Bumps whenever `source` is re-rendered (new crop or look). */
  sourceVersion: string
  design: Design
  onChange: (patch: Partial<Design>) => void
  /** Live card, shown while the "Your words" frame is chosen so typing is visible. */
  preview?: ReactNode
}

export function FrameSheet({ open, onClose, source, sourceVersion, design, onChange, preview }: FrameSheetProps) {
  const [category, setCategory] = useState<Category | 'all'>('all')
  const shown = FRAMES.filter((f) => category === 'all' || f.category === category)
  const custom = design.frame === 'custom'
  // Typing picks the "Your words" frame; its style and position stay if it was already chosen.
  const setWords = (words: string) => onChange(custom ? { words } : { words, frame: 'custom', variant: 0, place: DEFAULT_PLACEMENT })
  const surprise = () => {
    const options = SLANG.filter((s) => s !== design.words)
    setWords(options[Math.floor(Math.random() * options.length)])
  }
  return (
    <Sheet open={open} onClose={onClose} title="Choose a frame" subtitle="Previewed with your photo." preview={custom ? preview : undefined}>
      <p className="eyebrow">Frame colour</p>
      <ColourDots mixer label="Frame colour" swatches={FRAME_COLOURS} value={design.frameColor} onChange={(frameColor) => onChange({ frameColor })} />
      <hr />
      <ScrollRow className="pills-scroll">
        <JellyRadio
          {...JELLY_THEME}
          role="tablist"
          ariaLabel="Frame categories"
          className="jelly-app jelly-pills"
          size="lg"
          items={CATEGORIES.map((c) => ({ value: c.key, label: c.key === 'all' ? `${c.label} · ${FRAMES.length}` : c.label }))}
          value={category}
          onChange={(key) => setCategory(key as Category | 'all')}
          radius={999}
          swell={0.12}
          barge={4}
        />
      </ScrollRow>
      {(custom || category === 'words') && (
        <div className="words-field">
          <label className="eyebrow" htmlFor="frame-words">Your words</label>
          <textarea
            id="frame-words"
            className="text-input words-input"
            value={design.words}
            rows={2}
            maxLength={MAX_WORDS_LENGTH}
            placeholder={'type anything\nnew line = new line'}
            onChange={(event) => setWords(event.target.value.split('\n').slice(0, MAX_WORD_LINES).join('\n'))}
          />
          <div className="words-actions">
            <button type="button" className="pill" onClick={surprise}>🎲 Surprise me</button>
            <span className="words-count" aria-live="polite">{design.words.length}/{MAX_WORDS_LENGTH} · up to {MAX_WORD_LINES} lines</span>
          </div>
        </div>
      )}
      <div className="thumb-grid">
        {shown.map((f, i) => (
          <button
            key={f.key}
            type="button"
            className="thumb"
            aria-pressed={design.frame === f.key}
            onClick={() => onChange({ frame: f.key, variant: 0, place: DEFAULT_PLACEMENT })}
          >
            <span className="thumb-art">
              {source && (
                <Thumb
                  label={f.name}
                  delay={i * 12}
                  art={`${f.key}:${design.paper}:${design.paperColor}:${source.width}x${source.height}:${sourceVersion}${f.key === 'custom' ? `:${design.words}` : ''}`}
                  paint={() => paperPanel(source, { frame: f.key, variant: 0, words: design.words, place: DEFAULT_PLACEMENT, paper: design.paper, paperColor: design.paperColor, shadow: 30 })}
                />
              )}
              {design.frame === f.key && <span className="thumb-check" aria-hidden="true">✓</span>}
            </span>
            <span className="thumb-name">{f.name}</span>
          </button>
        ))}
      </div>
    </Sheet>
  )
}

interface PaperSheetProps {
  /** Bumps when a scanned texture loads. */
  ready: number
  open: boolean
  onClose: () => void
  design: Design
  onChange: (patch: Partial<Design>) => void
  preview?: ReactNode
}

export function PaperSheet({ open, onClose, design, onChange, ready, preview }: PaperSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Choose paper" subtitle="The sheet your cut-outs sit on." preview={preview}>
      <p className="eyebrow">Paper colour</p>
      <ColourDots mixer label="Paper colour" swatches={PAPER_COLOURS} value={design.paperColor} onChange={(paperColor) => onChange({ paperColor })} />
      <hr />
      <div className="thumb-grid">
        {PAPERS.map((p, i) => (
          <button key={p.kind} type="button" className="thumb" aria-pressed={design.paper === p.kind} onClick={() => onChange({ paper: p.kind })}>
            <span className="thumb-art">
              <Thumb label={p.name} delay={i * 20} art={`${p.kind}:${design.paperColor}:${ready}`} paint={() => paperSheet(320, 320, p.kind, design.paperColor)} />
              {design.paper === p.kind && <span className="thumb-check" aria-hidden="true">✓</span>}
            </span>
            <span className="thumb-name">{p.name}</span>
          </button>
        ))}
      </div>
    </Sheet>
  )
}

export function PaperSwatch({ kind, colour, ready }: { kind: PaperKind; colour: string; ready: number }) {
  return <Thumb label="" art={`${kind}:${colour}:${ready}`} paint={() => paperSheet(240, 160, kind, colour)} />
}

interface TextSheetProps {
  open: boolean
  onClose: () => void
  caption: Design['caption']
  onChange: (caption: Design['caption']) => void
  preview?: ReactNode
}

export function TextSheet({ open, onClose, caption, onChange, preview }: TextSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Add words" subtitle="A caption on the paper." preview={preview}>
      <input
        className="text-input"
        value={caption.text}
        maxLength={42}
        placeholder="hello, sunshine"
        aria-label="Caption"
        onChange={(event) => onChange({ ...caption, text: event.target.value })}
        style={{ font: fontCss(caption.font, 26) }}
      />
      <p className="eyebrow">Text colour</p>
      <ColourDots mixer label="Text colour" swatches={TEXT_COLOURS} value={caption.color} onChange={(color) => onChange({ ...caption, color })} />
      <Slider label="Size" value={caption.size} min={40} max={200} reset={100} readout={`${caption.size}%`} ends={['small', 'huge']} onChange={(size) => onChange({ ...caption, size })} />
      <hr />
      {FONT_GROUPS.map((group) => (
        <div key={group} className="font-group">
          <p className="eyebrow">{group}</p>
          <div className="font-list" role="radiogroup" aria-label={`${group} fonts`}>
            {FONTS.filter((f) => f.group === group).map((f) => (
              <button key={f.key} type="button" role="radio" aria-checked={caption.font === f.key} className="font-option" onClick={() => onChange({ ...caption, font: f.key })}>
                <span className="font-sample" style={{ font: fontCss(f.key, 28), color: caption.color }}>{caption.text.trim().split(/\s+/)[0].slice(0, 8) || 'Aa'}</span>
                <span className="font-name">{f.name}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </Sheet>
  )
}

interface LookSheetProps {
  open: boolean
  onClose: () => void
  look: Look
  onChange: (look: Look) => void
  preview?: ReactNode
}

export function LookSheet({ open, onClose, look, onChange, preview }: LookSheetProps) {
  const set = <K extends keyof Look>(key: K) => (value: Look[K]) => onChange({ ...look, [key]: value })
  return (
    <Sheet open={open} onClose={onClose} title="Film look" subtitle="Colour the photo before it's cut." preview={preview}>
      <div className="presets" role="radiogroup" aria-label="Look">
        {(Object.keys(PRESETS) as PresetId[]).map((id) => (
          <button key={id} type="button" role="radio" aria-checked={look.preset === id} className="preset" onClick={() => set('preset')(id)}>
            <span className="preset-chip" style={{ background: PRESETS[id].chip }} />
            {PRESETS[id].label}
          </button>
        ))}
      </div>
      {look.preset !== 'none' && <Slider label="Strength" value={look.strength} min={0} max={100} reset={70} readout={`${look.strength}%`} onChange={set('strength')} />}
      <hr />
      <div className="slider-grid">
        <Slider label="Exposure" value={look.exposure} onChange={set('exposure')} />
        <Slider label="Contrast" value={look.contrast} onChange={set('contrast')} />
        <Slider label="Highlights" value={look.highlights} onChange={set('highlights')} />
        <Slider label="Shadows" value={look.shadows} onChange={set('shadows')} />
        <Slider label="Warmth" value={look.temperature} onChange={set('temperature')} />
        <Slider label="Tint" value={look.tint} onChange={set('tint')} />
        <Slider label="Saturation" value={look.saturation} onChange={set('saturation')} />
        <Slider label="Fade" value={look.fade} min={0} onChange={set('fade')} />
        <Slider label="Glow" value={look.glow} min={0} onChange={set('glow')} />
        <Slider label="Grain" value={look.grain} min={0} onChange={set('grain')} />
        <Slider label="Vignette" value={look.vignette} min={0} onChange={set('vignette')} />
      </div>
      <button type="button" className="pill pill-outline pill-block" onClick={() => onChange(DEFAULT_LOOK)}>Reset look</button>
    </Sheet>
  )
}

const ASPECTS: { value: Aspect; label: string }[] = [
  { value: '4:5', label: '4:5' }, { value: '1:1', label: '1:1' }, { value: '3:4', label: '3:4' },
  { value: '8:5', label: '8:5' }, { value: '9:16', label: '9:16' }, { value: 'original', label: 'Original' },
]

interface CropSheetProps {
  open: boolean
  onClose: () => void
  photo: HTMLCanvasElement | null
  crop: Crop
  onChange: (crop: Crop) => void
}

/** Whole photo, dimmed outside the crop window; drag the window, scroll or slide to zoom. */
export function CropSheet({ open, onClose, photo, crop, onChange }: CropSheetProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{ x: number; y: number; crop: Crop } | null>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!open || !photo || !canvas) return
    const box = Math.min(560, window.innerWidth - 48)
    const scale = Math.min(box / photo.width, (window.innerHeight * 0.45) / photo.height)
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(photo.width * scale * dpr)
    canvas.height = Math.round(photo.height * scale * dpr)
    canvas.style.width = `${photo.width * scale}px`
    const g = canvas.getContext('2d')
    if (!g) return
    const k = canvas.width / photo.width
    g.save()
    if (crop.flip) { g.translate(canvas.width, 0); g.scale(-1, 1) }
    g.drawImage(photo, 0, 0, canvas.width, canvas.height)
    g.restore()
    const r = cropRect(crop, photo)
    const x = (crop.flip ? photo.width - r.sx - r.sw : r.sx) * k
    g.fillStyle = 'rgba(40,28,22,0.58)'
    g.beginPath()
    g.rect(0, 0, canvas.width, canvas.height)
    g.rect(x, r.sy * k, r.sw * k, r.sh * k)
    g.fill('evenodd')
    g.setLineDash([6 * dpr, 5 * dpr])
    g.lineWidth = 1.5 * dpr
    g.strokeStyle = 'rgba(255,255,255,0.95)'
    g.strokeRect(x, r.sy * k, r.sw * k, r.sh * k)
  }, [open, photo, crop])

  useEffect(() => {
    const canvas = ref.current
    if (!open || !canvas) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      onChange({ ...crop, zoom: Math.min(4, Math.max(1, crop.zoom * Math.exp(-event.deltaY * 0.002))) })
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [open, crop, onChange])

  const onDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, y: event.clientY, crop }
  }
  const onMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const start = drag.current
    if (!start || !photo) return
    const k = photo.width / event.currentTarget.getBoundingClientRect().width
    const dir = start.crop.flip ? -1 : 1
    const r = cropRect(start.crop, photo)
    const next = cropRect({ ...start.crop, x: r.cx + (dir * (event.clientX - start.x) * k) / photo.width, y: r.cy + ((event.clientY - start.y) * k) / photo.height }, photo)
    onChange({ ...start.crop, x: next.cx, y: next.cy })
  }

  return (
    <Sheet open={open} onClose={onClose} title="Crop" subtitle="Drag the window. Scroll or slide to zoom.">
      <div className="crop-stage">
        <canvas ref={ref} className="crop-canvas" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }} />
      </div>
      <div className="pills-wrap" role="radiogroup" aria-label="Shape">
        {ASPECTS.map((a) => (
          <button key={a.value} type="button" role="radio" aria-checked={crop.aspect === a.value} className="pill pill-outline" onClick={() => onChange({ ...crop, aspect: a.value })}>
            {a.label}
          </button>
        ))}
      </div>
      <Slider label="Zoom" value={Math.round(crop.zoom * 100)} min={100} max={400} reset={100} readout={`${crop.zoom.toFixed(1)}×`} onChange={(v) => onChange({ ...crop, zoom: v / 100 })} />
      <div className="row-gap">
        <button type="button" className="pill pill-outline" onClick={() => onChange({ ...crop, flip: !crop.flip })} aria-pressed={crop.flip}>
          <span className="pill-icon">{Icon.flip}</span> Flip
        </button>
        <button type="button" className="pill pill-outline" onClick={() => onChange({ ...crop, zoom: 1, x: 0.5, y: 0.5 })}>Centre</button>
      </div>
    </Sheet>
  )
}
