import { ctx2d, makeCanvas } from './canvas'
import { paperSheet, type PaperKind } from './paper'
import { DEFAULT_PLACEMENT, FRAME_BY_KEY, paintPattern, piecesFor, type Placement } from './patterns'

export type Aspect = '4:5' | '1:1' | '8:5' | '3:4' | '9:16' | 'original'

export interface Crop {
  aspect: Aspect
  /** 1 = the largest window that fits; larger zooms in. */
  zoom: number
  /** Centre of the crop window, 0–1 of the photo. */
  x: number
  y: number
  flip: boolean
}

export type Layout = 'top' | 'below' | 'left' | 'right' | 'nopaper'

export type FontGroup = 'Everyday' | 'Handwritten' | 'Script' | 'Bold' | 'Classic' | 'Retro'

export const FONT_GROUPS: FontGroup[] = ['Everyday', 'Handwritten', 'Script', 'Bold', 'Classic', 'Retro']

/** `css` is a canvas font shorthand at 1px; `fontCss` swaps in the real size. */
export const FONTS = [
  { key: 'archivo', name: 'Archivo', group: 'Everyday', css: '700 1px "Archivo Narrow Variable"' },
  { key: 'fredoka', name: 'Fredoka', group: 'Everyday', css: '600 1px Fredoka' },
  { key: 'bebas', name: 'Bebas Neue', group: 'Everyday', css: '400 1px "Bebas Neue"' },
  { key: 'mono', name: 'Space Mono', group: 'Everyday', css: '700 1px "Space Mono"' },
  { key: 'caveat', name: 'Caveat', group: 'Handwritten', css: '600 1px Caveat' },
  { key: 'marker', name: 'Marker', group: 'Handwritten', css: '400 1px "Permanent Marker"' },
  { key: 'gloria', name: 'Gloria', group: 'Handwritten', css: '400 1px "Gloria Hallelujah"' },
  { key: 'indie', name: 'Indie Flower', group: 'Handwritten', css: '400 1px "Indie Flower"' },
  { key: 'amatic', name: 'Amatic', group: 'Handwritten', css: '700 1px "Amatic SC"' },
  { key: 'pacifico', name: 'Pacifico', group: 'Script', css: '400 1px Pacifico' },
  { key: 'dancing', name: 'Dancing', group: 'Script', css: '700 1px "Dancing Script"' },
  { key: 'vibes', name: 'Great Vibes', group: 'Script', css: '400 1px "Great Vibes"' },
  { key: 'satisfy', name: 'Satisfy', group: 'Script', css: '400 1px Satisfy' },
  { key: 'lobster', name: 'Lobster', group: 'Script', css: '400 1px Lobster' },
  { key: 'shrikhand', name: 'Shrikhand', group: 'Bold', css: '400 1px Shrikhand' },
  { key: 'abril', name: 'Abril', group: 'Bold', css: '400 1px "Abril Fatface"' },
  { key: 'bungee', name: 'Bungee', group: 'Bold', css: '400 1px Bungee' },
  { key: 'fraunces', name: 'Fraunces', group: 'Classic', css: 'italic 600 1px "Fraunces Variable"' },
  { key: 'playfair', name: 'Playfair', group: 'Classic', css: 'italic 700 1px "Playfair Display"' },
  { key: 'cinzel', name: 'Cinzel', group: 'Classic', css: '700 1px Cinzel' },
  { key: 'righteous', name: 'Righteous', group: 'Retro', css: '400 1px Righteous' },
  { key: 'monoton', name: 'Monoton', group: 'Retro', css: '400 1px Monoton' },
  { key: 'pixel', name: 'Pixel', group: 'Retro', css: '400 1px "Press Start 2P"' },
] as const satisfies readonly { key: string; name: string; group: FontGroup; css: string }[]

export type FontKey = (typeof FONTS)[number]['key']

export const fontCss = (key: string, px: number) => (FONTS.find((f) => f.key === key) ?? FONTS[0]).css.replace('1px', `${px}px`)

export interface Design {
  frame: string
  variant: number
  /** What the "Your words" frame says; a line break starts a new line. */
  words: string
  /** Colour of the shapes on the photo half, or 'none'. */
  frameColor: string
  place: Placement
  layout: Layout
  paper: PaperKind
  paperColor: string
  /** 0 = flat … 100 = deep. */
  shadow: number
  /** `size` is a percentage of the default caption size. */
  caption: { text: string; font: FontKey; color: string; size: number }
}

export const DEFAULT_CROP: Crop = { aspect: '4:5', zoom: 1, x: 0.5, y: 0.5, flip: false }

export const DEFAULT_DESIGN: Design = {
  frame: 'star-swarm',
  variant: 0,
  words: '',
  frameColor: '#ffffff',
  place: DEFAULT_PLACEMENT,
  layout: 'top',
  paper: 'crumpled',
  paperColor: '#fbfaf6',
  shadow: 35,
  caption: { text: '', font: 'archivo', color: '#f4d86b', size: 100 },
}

export const shadowWord = (v: number) => (v === 0 ? 'flat' : v < 35 ? 'soft' : v < 70 ? 'medium' : 'deep')

const ASPECTS: Record<Exclude<Aspect, 'original'>, number> = { '4:5': 4 / 5, '1:1': 1, '8:5': 8 / 5, '3:4': 3 / 4, '9:16': 9 / 16 }

export function aspectOf(crop: Crop, photo: { width: number; height: number }): number {
  return crop.aspect === 'original' ? photo.width / photo.height : ASPECTS[crop.aspect]
}

/** The source rectangle the crop selects (centre clamped so it stays inside the photo). */
export function cropRect(crop: Crop, photo: { width: number; height: number }) {
  const ratio = aspectOf(crop, photo)
  let sw = photo.width
  let sh = sw / ratio
  if (sh > photo.height) { sh = photo.height; sw = sh * ratio }
  sw /= crop.zoom
  sh /= crop.zoom
  const cx = Math.min(photo.width - sw / 2, Math.max(sw / 2, crop.x * photo.width))
  const cy = Math.min(photo.height - sh / 2, Math.max(sh / 2, crop.y * photo.height))
  return { sx: cx - sw / 2, sy: cy - sh / 2, sw, sh, cx: cx / photo.width, cy: cy / photo.height }
}

/** Crops (and mirrors) into a canvas whose longest edge is at most `maxEdge`. */
export function cropPhoto(photo: HTMLCanvasElement, crop: Crop, maxEdge: number): HTMLCanvasElement {
  const { sx, sy, sw, sh } = cropRect(crop, photo)
  const scale = Math.min(1, maxEdge / Math.max(sw, sh))
  const out = makeCanvas(sw * scale, sh * scale)
  const g = ctx2d(out)
  g.imageSmoothingQuality = 'high'
  if (crop.flip) { g.translate(out.width, 0); g.scale(-1, 1) }
  g.drawImage(photo, sx, sy, sw, sh, 0, 0, out.width, out.height)
  return out
}

const SPOTS: Record<Layout, { paper: [number, number] | null; photo: [number, number]; cols: number; rows: number; seam?: 'top' | 'bottom' | 'left' | 'right' }> = {
  top: { paper: [0, 0], photo: [0, 1], cols: 1, rows: 2, seam: 'top' },
  below: { paper: [0, 1], photo: [0, 0], cols: 1, rows: 2, seam: 'bottom' },
  left: { paper: [0, 0], photo: [1, 0], cols: 2, rows: 1, seam: 'left' },
  right: { paper: [1, 0], photo: [0, 0], cols: 2, rows: 1, seam: 'right' },
  nopaper: { paper: null, photo: [0, 0], cols: 1, rows: 1 },
}

export const layoutColumns = (layout: Layout) => SPOTS[layout].cols
export const layoutRows = (layout: Layout) => SPOTS[layout].rows

/** The paper half: photo pieces cut along the pattern, lifted off the paper by the shadow. */
export function paperPanel(photo: HTMLCanvasElement, design: Pick<Design, 'frame' | 'variant' | 'place' | 'paper' | 'paperColor' | 'shadow'> & Partial<Pick<Design, 'words'>>): HTMLCanvasElement {
  const W = photo.width
  const H = photo.height
  const unit = Math.min(W, H)
  const out = makeCanvas(W, H)
  const g = ctx2d(out)
  g.drawImage(paperSheet(W, H, design.paper, design.paperColor), 0, 0)
  // Paint the frame as a mask, then keep only the photo inside it.
  const cut = makeCanvas(W, H)
  const c = ctx2d(cut)
  c.fillStyle = '#000'
  paintPattern(c, piecesFor(design.frame, design.variant, W / H, design.words), W, H, design.place, FRAME_BY_KEY[design.frame]?.rule)
  c.globalCompositeOperation = 'source-in'
  c.drawImage(photo, 0, 0)
  if (design.shadow > 0) {
    const s = design.shadow / 100
    g.shadowColor = `rgba(45,30,20,${0.16 + s * 0.34})`
    g.shadowBlur = unit * (0.002 + s * 0.02)
    g.shadowOffsetX = unit * s * 0.003
    g.shadowOffsetY = unit * (0.001 + s * 0.011)
  }
  g.drawImage(cut, 0, 0)
  return out
}

function drawCaption(g: CanvasRenderingContext2D, x: number, y: number, W: number, H: number, caption: Design['caption']) {
  const text = caption.text.trim()
  if (!text) return
  const unit = Math.min(W, H)
  let size = unit * 0.09 * ((caption.size ?? 100) / 100)
  g.save()
  g.font = fontCss(caption.font, size)
  const width = g.measureText(text).width
  if (width > W * 0.86) { size *= (W * 0.86) / width; g.font = fontCss(caption.font, size) }
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  g.lineJoin = 'round'
  g.lineWidth = Math.max(1, size * 0.07)
  g.strokeStyle = 'rgba(58,36,24,0.75)'
  // Keep the baseline far enough up that big or low-hanging letters stay on the panel.
  const ty = y + H - Math.max(unit * 0.07, size * 0.45)
  g.strokeText(text, x + W / 2, ty)
  g.fillStyle = caption.color
  g.fillText(text, x + W / 2, ty)
  g.restore()
}

export function composeCard(photo: HTMLCanvasElement, design: Design): HTMLCanvasElement {
  const W = photo.width
  const H = photo.height
  const spot = SPOTS[design.layout]
  const card = makeCanvas(W * spot.cols, H * spot.rows)
  const g = ctx2d(card)
  const unit = Math.min(W, H)

  if (spot.paper) g.drawImage(paperPanel(photo, design), spot.paper[0] * W, spot.paper[1] * H)

  const vx = spot.photo[0] * W
  const vy = spot.photo[1] * H
  g.drawImage(photo, vx, vy)
  if (design.frameColor !== 'none') {
    g.save()
    g.translate(vx, vy)
    g.fillStyle = design.frameColor
    paintPattern(g, piecesFor(design.frame, design.variant, W / H, design.words), W, H, design.place, FRAME_BY_KEY[design.frame]?.rule)
    g.restore()
  }
  // Where the two halves meet, the paper casts a soft shadow onto the photo.
  if (spot.seam && design.shadow > 0) {
    const depth = unit * 0.045
    const alpha = 0.06 + (design.shadow / 100) * 0.16
    const [x0, y0, x1, y1] = spot.seam === 'top' ? [0, 0, 0, depth] : spot.seam === 'bottom' ? [0, H, 0, H - depth] : spot.seam === 'left' ? [0, 0, depth, 0] : [W, 0, W - depth, 0]
    const grad = g.createLinearGradient(vx + x0, vy + y0, vx + x1, vy + y1)
    grad.addColorStop(0, `rgba(0,0,0,${alpha})`)
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grad
    g.fillRect(vx, vy, W, H)
  }

  const [tx, ty] = spot.paper ? [spot.paper[0] * W, spot.paper[1] * H] : [vx, vy]
  drawCaption(g, tx, ty, W, H, design.caption)
  return card
}
