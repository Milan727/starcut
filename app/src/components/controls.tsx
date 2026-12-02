import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import type { Swatch } from '../lib/palette'

interface SliderProps {
  label: string
  value: number
  min?: number
  max?: number
  reset?: number
  /** Text on the right of the label; defaults to the signed number. */
  readout?: string
  ends?: [string, string]
  onChange: (value: number) => void
}

export function Slider({ label, value, min = -100, max = 100, reset = 0, readout, ends, onChange }: SliderProps) {
  const pct = ((value - min) / (max - min)) * 100
  const origin = ((Math.min(Math.max(reset, min), max) - min) / (max - min)) * 100
  const shown = readout ?? (value > 0 && min < 0 ? `+${value}` : String(value))
  return (
    <label className="slider" onDoubleClick={() => onChange(reset)}>
      <span className="slider-head">
        <span className="eyebrow">{label}</span>
        <output className={value === reset && !readout ? 'is-default' : undefined}>{shown}</output>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        style={{ '--from': `${min < 0 ? Math.min(origin, pct) : 0}%`, '--to': `${min < 0 ? Math.max(origin, pct) : pct}%` } as CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {ends && <span className="slider-ends"><span>{ends[0]}</span><span>{ends[1]}</span></span>}
    </label>
  )
}

interface DotsProps {
  label: string
  swatches: Swatch[]
  value: string
  onChange: (hex: string) => void
  size?: 'sm' | 'lg'
  /** Adds a "mix your own" dot that opens a colour mixer under the row. */
  mixer?: boolean
}

export function ColourDots({ label, swatches, value, onChange, size = 'lg', mixer = false }: DotsProps) {
  const custom = value !== 'none' && !swatches.some((s) => s.hex.toLowerCase() === value.toLowerCase())
  const [mixing, setMixing] = useState(false)
  return (
    <>
      <div className={`dots dots-${size}`} role="radiogroup" aria-label={label}>
        {swatches.map((s) => (
          <button
            key={s.hex}
            type="button"
            role="radio"
            aria-checked={s.hex.toLowerCase() === value.toLowerCase()}
            aria-label={s.name}
            title={s.name}
            className={`dot${s.hex === 'none' ? ' dot-none' : ''}`}
            style={s.hex === 'none' ? undefined : { background: s.hex }}
            onClick={() => onChange(s.hex)}
          />
        ))}
        {mixer && (
          <button
            type="button"
            role="radio"
            aria-checked={custom}
            aria-expanded={mixing}
            aria-label={custom ? `Your colour ${value}` : 'Mix your own colour'}
            title="Mix your own"
            className={`dot dot-mixer${custom ? ' is-custom' : ''}`}
            style={custom ? { '--mixed': value } as CSSProperties : undefined}
            onClick={() => setMixing((m) => !m)}
          >
            <span aria-hidden="true">+</span>
          </button>
        )}
      </div>
      {mixer && mixing && <ColourMixer value={value === 'none' ? swatches.find((s) => s.hex !== 'none')?.hex ?? '#ffffff' : value} onChange={onChange} />}
    </>
  )
}

// ---- Colour mixer: saturation/brightness pad, hue strip, hex field, eyedropper. ----

type HSV = { h: number; s: number; v: number }

function hexToHsv(hex: string): HSV {
  const n = parseInt(hex.replace('#', ''), 16)
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b)
  let h = 0
  if (d) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: h * 60, s: max ? d / max : 0, v: max }
}

function hsvToHex({ h, s, v }: HSV): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255)
  }
  return `#${[f(5), f(3), f(1)].map((c) => c.toString(16).padStart(2, '0')).join('')}`
}

const HEX = /^#?[0-9a-f]{6}$/i

interface EyeDropperResult { sRGBHex: string }
declare global { interface Window { EyeDropper?: new () => { open: () => Promise<EyeDropperResult> } } }

export function ColourMixer({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  // Hue is kept here so it survives dragging to grey or black, where the hex forgets it.
  const [hsv, setHsv] = useState(() => hexToHsv(value))
  const [draft, setDraft] = useState(value)
  const padRef = useRef<HTMLDivElement>(null)
  const [lastValue, setLastValue] = useState(value)
  if (value !== lastValue) {
    setLastValue(value)
    setDraft(value)
    if (hsvToHex(hsv).toLowerCase() !== value.toLowerCase()) setHsv(hexToHsv(value))
  }

  const commit = (next: HSV) => { setHsv(next); onChange(hsvToHex(next)) }
  const fromPad = (event: PointerEvent | ReactPointerEvent) => {
    const rect = padRef.current?.getBoundingClientRect()
    if (!rect) return
    const s = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    const v = 1 - Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))
    commit({ ...hsv, s, v })
  }

  return (
    <div className="mixer">
      <div
        ref={padRef}
        className="mixer-pad"
        style={{ '--hue': `hsl(${hsv.h} 100% 50%)` } as CSSProperties}
        onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); fromPad(event) }}
        onPointerMove={(event) => { if (event.buttons) fromPad(event) }}
        role="slider"
        aria-label="Shade"
        aria-valuetext={`saturation ${Math.round(hsv.s * 100)}%, brightness ${Math.round(hsv.v * 100)}%`}
        tabIndex={0}
        onKeyDown={(event) => {
          const step = event.shiftKey ? 0.1 : 0.02
          const moves: Record<string, Partial<HSV>> = {
            ArrowLeft: { s: Math.max(0, hsv.s - step) }, ArrowRight: { s: Math.min(1, hsv.s + step) },
            ArrowUp: { v: Math.min(1, hsv.v + step) }, ArrowDown: { v: Math.max(0, hsv.v - step) },
          }
          if (moves[event.key]) { event.preventDefault(); commit({ ...hsv, ...moves[event.key] }) }
        }}
      >
        <span className="mixer-thumb" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hsvToHex(hsv) }} />
      </div>
      <input
        className="mixer-hue"
        type="range"
        min={0}
        max={359}
        value={Math.round(hsv.h)}
        aria-label="Hue"
        onChange={(event) => commit({ ...hsv, h: Number(event.target.value) })}
      />
      <div className="mixer-row">
        <span className="mixer-swatch" style={{ background: hsvToHex(hsv) }} />
        <input
          className="mixer-hex"
          value={draft}
          spellCheck={false}
          aria-label="Hex colour"
          onChange={(event) => {
            const text = event.target.value.trim()
            setDraft(text)
            if (HEX.test(text)) {
              const hex = text.startsWith('#') ? text.toLowerCase() : `#${text.toLowerCase()}`
              setHsv(hexToHsv(hex))
              onChange(hex)
            }
          }}
        />
        {typeof window !== 'undefined' && window.EyeDropper && (
          <button
            type="button"
            className="pill pill-outline"
            onClick={async () => {
              try {
                const { sRGBHex } = await new window.EyeDropper!().open()
                setHsv(hexToHsv(sRGBHex))
                onChange(sRGBHex.toLowerCase())
              } catch { /* picking was cancelled */ }
            }}
          >
            pick from screen
          </button>
        )}
      </div>
    </div>
  )
}

interface SheetProps {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  /** Pinned between the title and the scrolling controls, so it stays in view while editing. */
  preview?: ReactNode
}

export function Sheet({ open, title, subtitle, onClose, children, preview }: SheetProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    document.body.classList.add('has-sheet')
    return () => { window.removeEventListener('keydown', onKey); document.body.classList.remove('has-sheet') }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="sheet-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <span className="sheet-handle" aria-hidden="true" />
        <header className="sheet-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="pill pill-pink" onClick={onClose}>Done</button>
        </header>
        {preview && <div className="sheet-preview">{preview}</div>}
        <div className="sheet-body">{children}</div>
      </section>
    </div>
  )
}

/**
 * A row that scrolls sideways by touch, trackpad, mouse wheel, or dragging with the mouse.
 * The edges fade where more items are hidden, so it's clear the row continues.
 */
export function ScrollRow({ className = '', children, ...rest }: { className?: string; children: ReactNode; role?: string; 'aria-label'?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ left: false, right: false })
  const drag = useRef<{ x: number; scroll: number; moved: boolean } | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setEdges({ left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 })
    // A plain mouse wheel only scrolls up and down; turn that into sideways scrolling here.
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || el.scrollWidth <= el.clientWidth) return
      const before = el.scrollLeft
      el.scrollLeft += event.deltaY
      if (el.scrollLeft !== before) event.preventDefault()
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    el.addEventListener('wheel', onWheel, { passive: false })
    const resize = new ResizeObserver(update)
    resize.observe(el)
    return () => { el.removeEventListener('scroll', update); el.removeEventListener('wheel', onWheel); resize.disconnect() }
  }, [])

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return
    drag.current = { x: event.clientX, scroll: event.currentTarget.scrollLeft, moved: false }
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const dx = event.clientX - d.x
    if (!d.moved && Math.abs(dx) > 5) {
      d.moved = true
      event.currentTarget.setPointerCapture(event.pointerId)
      event.currentTarget.classList.add('is-dragging')
    }
    if (d.moved) event.currentTarget.scrollLeft = d.scroll - dx
  }
  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.currentTarget.classList.remove('is-dragging')
    // Leave `drag` set until the click that follows a drag has been swallowed.
    if (!drag.current?.moved) drag.current = null
  }

  return (
    <div
      ref={ref}
      {...rest}
      className={`scroll-row ${className}${edges.left ? ' fade-left' : ''}${edges.right ? ' fade-right' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClickCapture={(event) => {
        // A drag shouldn't also select the pill it started on.
        if (drag.current?.moved) { event.preventDefault(); event.stopPropagation() }
        drag.current = null
      }}
    >
      {children}
    </div>
  )
}

