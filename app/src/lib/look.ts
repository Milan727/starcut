import { ctx2d, makeCanvas, seeded, softBlur } from './canvas'

export type PresetId = 'none' | 'golden' | 'pastel' | 'cine' | 'disposable' | 'mono' | 'faded'

export interface Look {
  preset: PresetId
  /** 0–100: how strongly the preset is applied. */
  strength: number
  exposure: number
  contrast: number
  highlights: number
  shadows: number
  temperature: number
  tint: number
  saturation: number
  fade: number
  glow: number
  grain: number
  vignette: number
}

export const DEFAULT_LOOK: Look = {
  preset: 'golden',
  strength: 70,
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  temperature: 0,
  tint: 0,
  saturation: 0,
  fade: 0,
  glow: 0,
  grain: 0,
  vignette: 0,
}

type RGB = [number, number, number]

interface Preset {
  label: string
  /** Swatch for the picker. */
  chip: string
  contrast?: number
  saturation?: number
  fade?: number
  temperature?: number
  shadowTint?: RGB
  highlightTint?: RGB
  /** Per-channel output black / white points (0–1). */
  lift?: RGB
  gain?: RGB
}

export const PRESETS: Record<PresetId, Preset> = {
  none: { label: 'Natural', chip: 'linear-gradient(135deg,#d8d3cb,#8f8a82)' },
  golden: {
    label: 'Golden',
    chip: 'linear-gradient(135deg,#ffd48a,#c0623b)',
    contrast: 8, saturation: 6, temperature: 18,
    shadowTint: [-0.1, 0.05, 0.25], highlightTint: [0.6, 0.3, -0.2],
    lift: [0.03, 0.02, 0.03],
  },
  pastel: {
    label: 'Pastel',
    chip: 'linear-gradient(135deg,#fbd3e4,#b9c9f5)',
    contrast: -18, saturation: -12, fade: 22,
    shadowTint: [0.25, 0.1, 0.45], highlightTint: [0.45, 0.2, 0.25],
  },
  cine: {
    label: 'Cine',
    chip: 'linear-gradient(135deg,#f1a35d,#1f5f6b)',
    contrast: 16, saturation: -6,
    shadowTint: [-0.35, 0.15, 0.4], highlightTint: [0.5, 0.2, -0.3],
    gain: [1, 0.98, 0.94],
  },
  disposable: {
    label: 'Disposable',
    chip: 'linear-gradient(135deg,#f6e27a,#3f7b4a)',
    contrast: 22, saturation: 14, temperature: 8,
    shadowTint: [-0.1, 0.3, 0.05], highlightTint: [0.35, 0.25, -0.15],
    lift: [0.02, 0.04, 0.03],
  },
  mono: {
    label: 'Mono',
    chip: 'linear-gradient(135deg,#f2f2f2,#262626)',
    contrast: 14, saturation: -100, lift: [0.03, 0.03, 0.03],
  },
  faded: {
    label: 'Faded',
    chip: 'linear-gradient(135deg,#e8dfcf,#7d8f8c)',
    contrast: -10, saturation: -22, fade: 30,
    shadowTint: [0, 0.15, 0.2], highlightTint: [0.3, 0.2, 0.05],
  },
}

const toLinear = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
const toSrgb = (x: number) => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055)
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)

/** Folds the preset into the user's sliders, scaled by preset strength. */
function effective(look: Look) {
  const p = PRESETS[look.preset]
  const k = look.strength / 100
  return {
    contrast: look.contrast + (p.contrast ?? 0) * k,
    saturation: look.saturation + (p.saturation ?? 0) * k,
    fade: look.fade + (p.fade ?? 0) * k,
    temperature: look.temperature + (p.temperature ?? 0) * k,
    shadowTint: (p.shadowTint ?? [0, 0, 0]).map((v) => v * k) as RGB,
    highlightTint: (p.highlightTint ?? [0, 0, 0]).map((v) => v * k) as RGB,
    lift: (p.lift ?? [0, 0, 0]).map((v) => v * k) as RGB,
    gain: (p.gain ?? [1, 1, 1]).map((v) => 1 + (v - 1) * k) as RGB,
  }
}

/** One 256-entry curve per channel: white balance, exposure, tone and preset curves all folded in. */
function buildCurves(look: Look, fx: ReturnType<typeof effective>): Uint8ClampedArray[] {
  const t = fx.temperature / 100
  const m = look.tint / 100
  const wb: RGB = [1 + t * 0.16 + m * 0.06, 1 - m * 0.14, 1 - t * 0.2 + m * 0.06]
  const exposure = 2 ** ((look.exposure / 100) * 2)
  const shadows = look.shadows / 100
  const highlights = look.highlights / 100
  const contrast = fx.contrast / 100
  const fade = clamp01(fx.fade / 100)

  return [0, 1, 2].map((c) => {
    const curve = new Uint8ClampedArray(256)
    for (let v = 0; v < 256; v++) {
      let x = toSrgb(toLinear(v / 255) * wb[c] * exposure)
      // Soft shoulder instead of a hard clip, so bright skies keep some detail.
      const knee = 0.82
      if (x > knee) x = knee + (1 - knee) * (1 - Math.exp(-(x - knee) / (1 - knee)))
      x = clamp01(x)
      x += shadows * 0.22 * (1 - x) ** 2 * x * 6.75
      x += highlights * 0.22 * x ** 2 * (1 - x) * 6.75
      x = clamp01(x)
      if (contrast >= 0) {
        const s = x * x * (3 - 2 * x)
        x += (s - x) * contrast * 0.95
      } else {
        x += (0.5 - x) * -contrast * 0.45
      }
      x = fx.lift[c] + (fx.gain[c] - fx.lift[c]) * x
      x = fade * 0.13 + x * (1 - fade * 0.17)
      curve[v] = Math.round(clamp01(x) * 255)
    }
    return curve
  })
}

let grainTile: HTMLCanvasElement | null = null
function grain(): HTMLCanvasElement {
  if (grainTile) return grainTile
  grainTile = makeCanvas(256, 256)
  const g = ctx2d(grainTile)
  const image = g.createImageData(256, 256)
  const random = seeded(90210)
  for (let i = 0; i < image.data.length; i += 4) {
    // Sum of two uniforms: a softer, film-like distribution than plain white noise.
    const v = 128 + (random() + random() - 1) * 95
    image.data[i] = image.data[i + 1] = image.data[i + 2] = v
    image.data[i + 3] = 255
  }
  g.putImageData(image, 0, 0)
  return grainTile
}

/** Renders `source` with the look into a new canvas of the same size. */
export function applyLook(source: HTMLCanvasElement, look: Look): HTMLCanvasElement {
  const { width: W, height: H } = source
  const out = makeCanvas(W, H)
  const g = ctx2d(out, true)
  g.drawImage(source, 0, 0)
  const fx = effective(look)
  const [cr, cg, cb] = buildCurves(look, fx)
  const image = g.getImageData(0, 0, W, H)
  const px = image.data
  const sat = Math.max(0, 1 + fx.saturation / 100)
  const [sr, sg, sb] = fx.shadowTint
  const [hr, hg, hb] = fx.highlightTint
  const toning = sr || sg || sb || hr || hg || hb
  for (let i = 0; i < px.length; i += 4) {
    let r = cr[px[i]], gg = cg[px[i + 1]], b = cb[px[i + 2]]
    const luma = 0.2126 * r + 0.7152 * gg + 0.0722 * b
    if (sat !== 1) {
      r = luma + (r - luma) * sat
      gg = luma + (gg - luma) * sat
      b = luma + (b - luma) * sat
    }
    if (toning) {
      const l = luma / 255
      const ws = (1 - l) ** 2 * 30
      const wh = l * l * 30
      r += sr * ws + hr * wh
      gg += sg * ws + hg * wh
      b += sb * ws + hb * wh
    }
    px[i] = r
    px[i + 1] = gg
    px[i + 2] = b
  }
  g.putImageData(image, 0, 0)

  if (look.glow > 0) {
    // Bloom from the brightest areas only, spread wide and screened back on.
    const scale = Math.min(1, 640 / Math.max(W, H))
    const small = makeCanvas(W * scale, H * scale)
    const s = ctx2d(small, true)
    s.drawImage(out, 0, 0, small.width, small.height)
    const hi = s.getImageData(0, 0, small.width, small.height)
    const d = hi.data
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
      const w = Math.max(0, (lum - 150) / 105) ** 1.5
      d[i] *= w
      d[i + 1] *= w * 0.96
      d[i + 2] *= w * 0.9
    }
    s.putImageData(hi, 0, 0)
    const halo = softBlur(small, Math.max(small.width, small.height) / 40)
    g.save()
    g.globalCompositeOperation = 'screen'
    g.globalAlpha = Math.min(1, (look.glow / 100) * 1.1)
    g.drawImage(halo, 0, 0, W, H)
    g.restore()
  }

  if (look.vignette > 0) {
    const r = Math.hypot(W, H) / 2
    const gradient = g.createRadialGradient(W / 2, H / 2, r * 0.35, W / 2, H / 2, r)
    gradient.addColorStop(0, 'rgba(0,0,0,0)')
    gradient.addColorStop(1, `rgba(0,0,0,${(look.vignette / 100) * 0.75})`)
    g.save()
    g.fillStyle = gradient
    g.fillRect(0, 0, W, H)
    g.restore()
  }

  if (look.grain > 0) {
    // Grain size follows the picture size so preview and export look the same.
    const scale = Math.max(1, Math.max(W, H) / 1400)
    const pattern = g.createPattern(grain(), 'repeat')
    if (pattern) {
      pattern.setTransform(new DOMMatrix().scale(scale))
      g.save()
      g.globalCompositeOperation = 'overlay'
      g.globalAlpha = (look.grain / 100) * 0.55
      g.fillStyle = pattern
      g.fillRect(0, 0, W, H)
      g.restore()
    }
  }
  return out
}
