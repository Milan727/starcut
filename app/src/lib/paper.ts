import { ctx2d, makeCanvas, seeded, softBlur } from './canvas'

export type PaperKind =
  | 'crumpled' | 'linen' | 'kraft' | 'dotted' | 'grid' | 'plain'
  | 'coldpress' | 'speckled' | 'tissue' | 'ribbed' | 'cardstock' | 'scuffed'

/** `scan` papers are photographed textures (ambientCG, CC0) in public/paper/; the rest are drawn. */
export const PAPERS: { kind: PaperKind; name: string; scan?: boolean }[] = [
  { kind: 'crumpled', name: 'Crumpled paper' },
  { kind: 'tissue', name: 'Tissue', scan: true },
  { kind: 'coldpress', name: 'Cold-press', scan: true },
  { kind: 'linen', name: 'Linen' },
  { kind: 'ribbed', name: 'Ribbed kraft', scan: true },
  { kind: 'kraft', name: 'Recycled' },
  { kind: 'speckled', name: 'Speckled board', scan: true },
  { kind: 'cardstock', name: 'Card stock', scan: true },
  { kind: 'scuffed', name: 'Scuffed card', scan: true },
  { kind: 'dotted', name: 'Dot grid' },
  { kind: 'grid', name: 'Graph paper' },
  { kind: 'plain', name: 'Smooth' },
]

const scans = new Map<PaperKind, HTMLImageElement>()
const pending = new Set<PaperKind>()
const listeners = new Set<() => void>()

/** Called whenever a scanned texture finishes loading, so the preview can repaint. */
export function onPaperTextures(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Number of scanned textures ready; changes whenever one arrives (useful as a redraw key). */
export const paperTexturesReady = () => scans.size

function scan(kind: PaperKind): HTMLImageElement | null {
  const ready = scans.get(kind)
  if (ready) return ready
  if (!pending.has(kind)) {
    pending.add(kind)
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      scans.set(kind, img)
      cache.clear()
      listeners.forEach((listener) => listener())
    }
    img.onerror = () => pending.delete(kind)
    img.src = `${import.meta.env.BASE_URL}paper/${kind}.jpg`
  }
  return null
}

function relief(W: number, H: number, kind: PaperKind): HTMLCanvasElement | null {
  const unit = Math.min(W, H)
  const random = seeded(4021)
  const c = makeCanvas(W, H)
  const g = ctx2d(c)
  g.fillStyle = 'rgb(128,128,128)'
  g.fillRect(0, 0, W, H)

  if (PAPERS.find((p) => p.kind === kind)?.scan) {
    const img = scan(kind)
    if (!img) return null // drawn plain until the texture arrives
    // The scans tile seamlessly; one tile spans most of the panel so grain size stays natural.
    const pattern = g.createPattern(img, 'repeat')
    if (pattern) {
      const tile = unit * 0.85
      pattern.setTransform(new DOMMatrix().scale(tile / img.width))
      g.fillStyle = pattern
      g.fillRect(0, 0, W, H)
    }
    return c
  }

  if (kind === 'crumpled') {
    // Facets: big soft light/dark patches.
    for (let i = 0; i < 70; i++) {
      const x = random() * W, y = random() * H, r = unit * (0.08 + random() * 0.3)
      const grad = g.createRadialGradient(x, y, 0, x, y, r)
      const v = random() > 0.5 ? 255 : 0
      grad.addColorStop(0, `rgba(${v},${v},${v},${0.06 + random() * 0.08})`)
      grad.addColorStop(1, `rgba(${v},${v},${v},0)`)
      g.fillStyle = grad
      g.fillRect(x - r, y - r, r * 2, r * 2)
    }
    // Creases: a dark fold with a highlight beside it.
    g.lineCap = 'round'
    for (let i = 0; i < 34; i++) {
      let x = random() * W, y = random() * H
      let a = random() * Math.PI * 2
      const segments = 3 + Math.floor(random() * 5)
      const pts: [number, number][] = [[x, y]]
      for (let s = 0; s < segments; s++) {
        a += (random() - 0.5) * 0.9
        const len = unit * (0.05 + random() * 0.14)
        x += Math.cos(a) * len; y += Math.sin(a) * len
        pts.push([x, y])
      }
      const lw = Math.max(1.2, unit * 0.003)
      for (const [dx, colour] of [[lw * 1.2, 'rgba(255,255,255,0.6)'], [0, 'rgba(0,0,0,0.45)']] as const) {
        g.strokeStyle = colour
        g.lineWidth = lw
        g.beginPath()
        pts.forEach(([px, py], k) => (k ? g.lineTo(px + dx, py + dx) : g.moveTo(px + dx, py + dx)))
        g.stroke()
      }
    }
    const soft = softBlur(c, 2)
    g.drawImage(soft, 0, 0)
  }

  if (kind === 'linen') {
    const step = Math.max(2, unit / 260)
    for (let y = 0; y < H; y += step) {
      const v = random() > 0.5 ? 255 : 0
      g.fillStyle = `rgba(${v},${v},${v},${0.04 + random() * 0.1})`
      g.fillRect(0, y, W, step * 0.5)
    }
    for (let x = 0; x < W; x += step) {
      const v = random() > 0.5 ? 255 : 0
      g.fillStyle = `rgba(${v},${v},${v},${0.04 + random() * 0.1})`
      g.fillRect(x, 0, step * 0.5, H)
    }
  }

  if (kind === 'kraft') {
    for (let i = 0; i < 1400; i++) {
      const v = random() > 0.4 ? 0 : 255
      g.fillStyle = `rgba(${v},${v},${v},${0.15 + random() * 0.3})`
      const s = Math.max(0.8, unit * 0.0015 * (0.5 + random()))
      g.fillRect(random() * W, random() * H, s, s)
    }
    g.lineCap = 'round'
    for (let i = 0; i < 380; i++) {
      const x = random() * W, y = random() * H, a = random() * Math.PI, len = unit * (0.008 + random() * 0.03)
      const v = random() > 0.5 ? 255 : 30
      g.strokeStyle = `rgba(${v},${v},${v},0.25)`
      g.lineWidth = Math.max(0.6, unit * 0.001)
      g.beginPath()
      g.moveTo(x, y)
      g.quadraticCurveTo(x + Math.cos(a + 0.7) * len * 0.5, y + Math.sin(a + 0.7) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len)
      g.stroke()
    }
  }

  // A whisper of mottling on everything but smooth paper.
  if (kind !== 'plain') {
    const mottle = makeCanvas(40, Math.max(2, (40 * H) / W))
    const m = ctx2d(mottle)
    const img = m.createImageData(mottle.width, mottle.height)
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 128 + (random() - 0.5) * 40
      img.data[i + 3] = 255
    }
    m.putImageData(img, 0, 0)
    g.globalAlpha = 0.35
    g.imageSmoothingQuality = 'high'
    g.drawImage(mottle, 0, 0, W, H)
    g.globalAlpha = 1
  } else {
    return null
  }
  return c
}

const cache = new Map<string, HTMLCanvasElement>()

export function paperSheet(W: number, H: number, kind: PaperKind, colour: string): HTMLCanvasElement {
  const key = `${Math.round(W)}x${Math.round(H)}:${kind}:${colour}`
  const hit = cache.get(key)
  if (hit) return hit
  const canvas = makeCanvas(W, H)
  const g = ctx2d(canvas)
  g.fillStyle = colour
  g.fillRect(0, 0, W, H)
  const tex = relief(canvas.width, canvas.height, kind)
  if (tex) {
    // Remap the mid-grey relief so it can be multiplied: grey becomes a faint tint, dark
    // creases get darker, highlights come back up to white. This shows on white paper too,
    // where overlay/soft-light have nothing left to brighten.
    const t = ctx2d(tex, true)
    const img = t.getImageData(0, 0, tex.width, tex.height)
    const d = img.data
    for (let i = 0; i < d.length; i += 4) {
      const v = d[i]
      const m = v >= 128 ? 244 + ((v - 128) * 11) / 127 : 244 - ((128 - v) * 105) / 128
      d[i] = d[i + 1] = d[i + 2] = m
    }
    t.putImageData(img, 0, 0)
    g.save()
    g.globalCompositeOperation = 'multiply'
    g.drawImage(tex, 0, 0)
    g.restore()
  }
  const unit = Math.min(W, H)
  if (kind === 'dotted' || kind === 'grid') {
    const step = unit / 22
    g.save()
    g.fillStyle = g.strokeStyle = 'rgba(70,50,40,0.22)'
    g.lineWidth = Math.max(0.7, unit * 0.0012)
    for (let x = step / 2; x < W; x += step) {
      for (let y = step / 2; y < H; y += step) {
        if (kind === 'dotted') {
          g.beginPath()
          g.arc(x, y, Math.max(0.8, unit * 0.0022), 0, Math.PI * 2)
          g.fill()
        }
      }
      if (kind === 'grid') { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke() }
    }
    if (kind === 'grid') for (let y = step / 2; y < H; y += step) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke() }
    g.restore()
  }
  cache.set(key, canvas)
  if (cache.size > 12) cache.delete(cache.keys().next().value!)
  return canvas
}
