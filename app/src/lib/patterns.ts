import { seeded } from './canvas'

/**
 * Frame patterns. Every pattern is generated (never a bitmap), in "units" where 1 = the panel's
 * shorter side and (0, 0) is the panel centre, so the same seed draws the same picture at any size.
 */

export type Shape = 'star' | 'sparkle' | 'heart' | 'dot' | 'square' | 'pixel' | 'snowflake' | 'bird' | 'leaf' | 'daisy' | 'moon' | 'stamp' | 'block' | 'text'

export interface Piece {
  shape: Shape
  x: number
  y: number
  /** Radius in units. */
  r: number
  rot: number
  /** Stamps only: half-width / half-height in units. */
  w?: number
  h?: number
  /** Text only: the words, a canvas font shorthand at 1px (`r` is the font size in units), and the widest it may run, as a share of the panel's width. */
  text?: string
  font?: string
  fit?: number
}

export type Category = 'stars' | 'words' | 'pixel' | 'hearts' | 'nature' | 'shapes' | 'stamps'

export interface FrameDef {
  key: string
  name: string
  category: Category
  /** Even-odd lets overlapping pieces punch tiny holes through each other: the swarm texture. */
  rule: CanvasFillRule
  /** Patterns that should cover the whole panel get its aspect (width / height). */
  /** Pass `variant` through when the frame designs its own 1 · 2 · 3 looks (see `ownVariants`). */
  build: (random: () => number, aspect: number, variant: number, text: string) => Piece[]
  /** Symmetric frames can't be varied by re-rolling and mirroring, so they draw each variant themselves. */
  ownVariants?: boolean
}

export const CATEGORIES: { key: Category | 'all'; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'stars', label: 'Stars' },
  { key: 'words', label: 'Words' },
  { key: 'pixel', label: 'Pixel' },
  { key: 'hearts', label: 'Hearts' },
  { key: 'nature', label: 'Nature' },
  { key: 'shapes', label: 'Shapes' },
  { key: 'stamps', label: 'Stamps' },
]

type Rand = () => number
type Point = [number, number]

const gauss = (random: Rand) => {
  const u = Math.max(1e-9, random())
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random())
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const pick = <T,>(random: Rand, items: T[]) => items[Math.floor(random() * items.length)]
/** Hearts and birds read best roughly upright, whatever angle the generator rolled. */
const upright = (shape: Shape, rot: number) => (shape === 'heart' || shape === 'bird' ? rot * 0.25 : rot)

function bezier(p0: Point, p1: Point, p2: Point, t: number): { p: Point; n: Point; angle: number } {
  const u = 1 - t
  const p: Point = [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]
  const d: Point = [2 * u * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]), 2 * u * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1])]
  const len = Math.hypot(d[0], d[1]) || 1
  return { p, n: [-d[1] / len, d[0] / len], angle: Math.atan2(d[1], d[0]) }
}

interface StreamOptions {
  count: number
  shapes: Shape[]
  curve: [Point, Point, Point]
  /** Where along the curve the crowd is densest (0–1). */
  peak?: number
  spread?: number
  size: [number, number]
  /** Share of loose pieces drifting away from the crowd. */
  strays?: number
}

/** A crowd of small pieces flowing along a curve, thick in the middle and thinning out. */
function stream(random: Rand, o: StreamOptions): Piece[] {
  const pieces: Piece[] = []
  const peak = o.peak ?? 0.6
  const spread = o.spread ?? 0.11
  for (let i = 0; i < o.count; i++) {
    if (random() < (o.strays ?? 0.08)) {
      const shape = pick(random, o.shapes)
      pieces.push({ shape, x: (random() - 0.5) * 0.92, y: (random() - 0.5) * 0.92, r: o.size[0] * (0.7 + random() * 0.6), rot: upright(shape, random() * Math.PI) })
      continue
    }
    const t = clamp(peak + gauss(random) * 0.24, 0, 1)
    const { p, n } = bezier(...o.curve, t)
    const crowd = 0.3 + 0.7 * Math.exp(-(((t - peak) / 0.22) ** 2))
    const off = gauss(random) * spread * crowd
    const shape = pick(random, o.shapes)
    pieces.push({
      shape,
      x: p[0] + n[0] * off,
      y: p[1] + n[1] * off,
      r: lerp(o.size[0], o.size[1], random() ** 1.6) * (0.75 + crowd * 0.5),
      rot: upright(shape, random() * Math.PI),
    })
  }
  return pieces
}

/** Pieces spaced along a curve, growing from start to end. */
function trail(random: Rand, curve: [Point, Point, Point], shapes: Shape[], count: number, size: [number, number], jitter = 0.025, follow = false): Piece[] {
  return Array.from({ length: count }, (_, i) => {
    const t = (i + random() * 0.6) / count
    const { p, n, angle } = bezier(...curve, t)
    const off = gauss(random) * jitter
    const shape = pick(random, shapes)
    return { shape, x: p[0] + n[0] * off, y: p[1] + n[1] * off, r: lerp(size[0], size[1], t) * (0.8 + random() * 0.4), rot: upright(shape, follow ? angle * 0.35 + gauss(random) * 0.15 : random() * Math.PI) }
  })
}

/** Scattered pieces that keep a little distance from each other. */
function scatter(random: Rand, count: number, shapes: Shape[], size: [number, number], area: [number, number], centre: Point = [0, 0], gap = 0.9): Piece[] {
  const pieces: Piece[] = []
  for (let i = 0; i < count * 40 && pieces.length < count; i++) {
    const r = lerp(size[0], size[1], random())
    const x = centre[0] + (random() - 0.5) * area[0]
    const y = centre[1] + (random() - 0.5) * area[1]
    if (pieces.every((p) => Math.hypot(p.x - x, p.y - y) > (p.r + r) * gap)) {
      pieces.push({ shape: pick(random, shapes), x, y, r, rot: (random() - 0.5) * 1.2 })
    }
  }
  return pieces
}

function cloud(random: Rand, count: number, shapes: Shape[], size: [number, number], centre: Point, sigma: Point): Piece[] {
  return Array.from({ length: count }, () => ({
    shape: pick(random, shapes),
    x: centre[0] + gauss(random) * sigma[0],
    y: centre[1] + gauss(random) * sigma[1],
    r: lerp(size[0], size[1], random() ** 2),
    rot: random() * Math.PI,
  }))
}

interface ClusterOptions {
  count: number
  strays: number
  shapes: Shape[]
  /** Piece radius range: keep it narrow so the clump reads as one even texture. */
  size: [number, number]
  /** Rough half-extent of the clump. */
  sigma: Point
  /** Max tilt either way, in radians: near-upright pieces look tidy. */
  tilt?: number
}

/**
 * One dense, lumpy clump of near-uniform pieces, plus a few evenly spaced strays around it.
 * Pieces may overlap a little, but rejection sampling keeps any two from stacking on each other.
 */
function cluster(random: Rand, o: ClusterOptions): Piece[] {
  const tilt = o.tilt ?? 0.3
  const make = (x: number, y: number, r: number): Piece => {
    const shape = pick(random, o.shapes)
    return { shape, x, y, r, rot: upright(shape, (random() - 0.5) * 2 * tilt) }
  }
  // A few overlapping lobes give the clump an organic outline instead of a perfect oval.
  const lobes: Point[] = Array.from({ length: 4 }, () => [gauss(random) * o.sigma[0] * 0.55, gauss(random) * o.sigma[1] * 0.55])
  const core: Piece[] = []
  for (let i = 0; i < o.count * 60 && core.length < o.count; i++) {
    const [lx, ly] = pick(random, lobes)
    const x = lx + gauss(random) * o.sigma[0] * 0.5
    const y = ly + gauss(random) * o.sigma[1] * 0.5
    const r = lerp(o.size[0], o.size[1], random())
    if (core.every((p) => Math.hypot(p.x - x, p.y - y) > (p.r + r) * 0.55)) core.push(make(x, y, r))
  }
  // Strays: spread over the panel, well apart from each other and from the clump.
  const strays: Piece[] = []
  for (let i = 0; i < o.strays * 200 && strays.length < o.strays; i++) {
    const x = (random() - 0.5) * 0.9
    const y = (random() - 0.5) * 0.9
    const nearCore = core.some((p) => Math.hypot(p.x - x, p.y - y) < 0.07)
    const crowded = strays.some((p) => Math.hypot(p.x - x, p.y - y) < 0.16)
    if (!nearCore && !crowded) strays.push(make(x, y, lerp(o.size[0], o.size[1], random())))
  }
  return core.concat(strays)
}

// ---- Words: slang cut out of the photo. ----

/** Fonts the word frames use, as canvas shorthands at 1px. All are bundled (see main.tsx). */
const FONT = {
  sans: '500 1px "Archivo Narrow Variable"',
  heavy: '700 1px "Archivo Narrow Variable"',
  didone: 'italic 700 1px "Playfair Display"',
  oldstyle: 'italic 400 1px "Crimson Text"',
  soft: 'italic 600 1px "Fraunces Variable"',
  marker: '400 1px "Permanent Marker"',
  poster: '400 1px "Bebas Neue"',
  mono: '700 1px "Space Mono"',
  fat: '400 1px "Abril Fatface"',
  bubbly: '400 1px Shrikhand',
  script: '400 1px Pacifico',
  pixel: '400 1px "Press Start 2P"',
}

/** Every font a frame draws with, so the app can load them before painting. */
export const FRAME_FONTS = Object.values(FONT)

interface WordsOptions {
  lines: string[]
  /** One font per variant (1 · 2 · 3). */
  fonts: [string, string, string]
  /** Font size in units. Too-wide text shrinks the whole frame until it fits. */
  size: number
  leading?: number
  /** Little extras (a star, sparkles) drawn with the words, per variant. */
  extras?: (variant: number) => Piece[]
  /** Shift the text block up or down to make room for extras. */
  y?: number
}

function words(variant: number, o: WordsOptions): Piece[] {
  const font = o.fonts[variant] ?? o.fonts[0]
  const lead = o.size * (o.leading ?? 1.08)
  const top = (o.y ?? 0) - ((o.lines.length - 1) * lead) / 2
  const pieces: Piece[] = o.lines.map((text, i) => ({ shape: 'text', text, font, x: 0, y: top + i * lead, r: o.size, rot: 0, fit: 0.86 }))
  return pieces.concat(o.extras?.(variant) ?? [])
}

/** Most lines a "Your words" frame shows, and most characters it accepts. */
export const MAX_WORD_LINES = 4
export const MAX_WORDS_LENGTH = 60

/** Ready-made slang for the "surprise me" button. */
export const SLANG = [
  'no cap', "it's giving", 'ate.', 'rent free', 'main character', 'lowkey obsessed', 'vibe check',
  'understood the assignment', 'touch grass', 'bestie', 'slay', 'era', 'iconic', 'girl dinner', 'feral', 'mood',
  'not me crying', 'ick', 'periodt', 'core memory', 'delulu', 'brb, thriving', 'say less', 'big yikes',
]

/** Greedy word wrap at `width` characters (a word longer than that keeps its own line). */
function wrap(line: string, width: number): string[] {
  const out: string[] = []
  for (const word of line.split(/\s+/)) {
    const last = out.length - 1
    if (last >= 0 && out[last].length + 1 + word.length <= width) out[last] += ` ${word}`
    else out.push(word)
  }
  return out
}

/** Lines longer than this wrap on their own, so a long phrase isn't shrunk to a thin strip. */
const WRAP_AT = 16

/**
 * The typed words as frame lines: one per line break, blanks dropped. Long lines wrap into the
 * fewest balanced lines that fit, while there's room under MAX_WORD_LINES.
 */
export function wordLines(text: string): string[] {
  const typed = text.split('\n').map((line) => line.trim().replace(/\s+/g, ' ')).filter(Boolean).slice(0, MAX_WORD_LINES)
  if (!typed.length) return ['your', 'words']
  let spare = MAX_WORD_LINES - typed.length
  return typed.flatMap((line) => {
    if (line.length <= WRAP_AT || spare <= 0) return [line]
    const want = Math.min(1 + spare, Math.ceil(line.length / WRAP_AT))
    // Narrowest width that still wraps into `want` lines, so the lines come out even.
    const longest = Math.max(...line.split(' ').map((w) => w.length))
    for (let width = longest; width <= line.length; width++) {
      const lines = wrap(line, width)
      if (lines.length <= want) {
        spare -= lines.length - 1
        return lines
      }
    }
    return [line]
  })
}

/** "Your words": whatever the person types, in a bold, a script and a serif style. */
function customWords(text: string, variant: number): Piece[] {
  const lines = wordLines(text)
  const leading = [1, 1.28, 1.08][variant] ?? 1
  // Big for a word or two; shorter per line as lines are added so the block stays on the panel.
  // Lines too wide for the panel shrink further when drawn (see `fit`).
  const size = Math.min([0.36, 0.26, 0.34][variant] ?? 0.36, 0.78 / (lines.length * leading))
  return words(variant, { lines, fonts: [FONT.heavy, FONT.script, FONT.didone], size, leading })
}

const star = (x: number, y: number, r: number, rot = 0): Piece => ({ shape: 'star', x, y, r, rot })
const sparkle = (x: number, y: number, r: number): Piece => ({ shape: 'sparkle', x, y, r, rot: 0 })

// ---- Pixel art: shapes built from square cells. ----

/** A drawing as text rows: `#` is a cell, anything else is empty. Centred on `centre`. */
function bitmap(rows: string[], cell: number, centre: Point = [0, 0]): Piece[] {
  const w = Math.max(...rows.map((row) => row.length))
  const pieces: Piece[] = []
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === '#') pieces.push({ shape: 'block', x: centre[0] + (i - (w - 1) / 2) * cell, y: centre[1] + (j - (rows.length - 1) / 2) * cell, r: cell, rot: 0 })
    }
  })
  return pieces
}

const PIXEL_SPARKS: Record<string, string[]> = {
  plus: ['.#.', '###', '.#.'],
  cross: ['..#..', '..#..', '##.##', '..#..', '..#..'],
  box: ['###', '#.#', '###'],
  diamond: ['.#.', '#.#', '.#.'],
  dot: ['#'],
}

/** Pixel sparkles at fixed spots, snapped to the cell grid so they line up with the drawing. */
function pixelSparks(cell: number, spots: [keyof typeof PIXEL_SPARKS, number, number][]): Piece[] {
  const snap = (v: number) => Math.round(v / cell) * cell
  return spots.flatMap(([kind, x, y]) => bitmap(PIXEL_SPARKS[kind], cell, [snap(x), snap(y)]))
}

/** An Archimedean spiral rasterised onto the cell grid: a one-cell line with stair-stepped curves. */
function pixelSpiral(cell: number, turns: number, radius: number): Piece[] {
  const seen = new Set<string>()
  const pieces: Piece[] = []
  for (let t = 0; t <= 1; t += 0.0004) {
    const a = t * turns * Math.PI * 2
    const d = cell * 0.6 + radius * t
    const gx = Math.round((Math.cos(a) * d) / cell)
    const gy = Math.round((Math.sin(a) * d) / cell)
    const key = `${gx},${gy}`
    if (seen.has(key)) continue
    seen.add(key)
    pieces.push({ shape: 'block', x: gx * cell, y: gy * cell, r: cell, rot: 0 })
  }
  return pieces
}

const PIXEL_FLOWER = [
  '...#.....#.....#...',
  '...##...###...##...',
  '...###.#####.###...',
  '...#############...',
  '...#############...',
  '....###########....',
  '.....#########.....',
  '......#######......',
  '........###........',
  '.........#.........',
  '.........#....###..',
  '.........#...#..#..',
  '..###....#..#...#..',
  '.#...#...#.#...#...',
  '.#....#..##..##....',
  '..#....#.#.##......',
  '...##...##.........',
  '.....###.#.........',
  '.........#.........',
  '.........#.........',
]

const PIXEL_HEART = [
  '..###...###..',
  '.#####.#####.',
  '#############',
  '#############',
  '#############',
  '.###########.',
  '..#########..',
  '...#######...',
  '....#####....',
  '.....###.....',
  '......#......',
]

const PIXEL_HEART_OUTLINE = [
  '..###...###..',
  '.#...#.#...#.',
  '#.....#.....#',
  '#...........#',
  '#...........#',
  '.#.........#.',
  '..#.......#..',
  '...#.....#...',
  '....#...#....',
  '.....#.#.....',
  '......#......',
]

/** 1: classic · 2: tilted as if stuck on by hand · 3: a pair, each showing its own part of the photo. */
function stampVariant(variant: number, w: number, h: number): Piece[] {
  if (variant === 1) return [{ shape: 'stamp', x: 0.01, y: 0, r: 1, rot: -0.1, w: w * 0.9, h: h * 0.9 }]
  if (variant === 2) {
    const sw = w * 0.52, sh = h * 0.52
    return [
      { shape: 'stamp', x: -sw - 0.03, y: -0.05, r: 1, rot: -0.07, w: sw, h: sh },
      { shape: 'stamp', x: sw + 0.03, y: 0.07, r: 1, rot: 0.06, w: sw, h: sh },
    ]
  }
  return [{ shape: 'stamp', x: 0, y: 0, r: 1, rot: 0, w, h }]
}

export const FRAMES: FrameDef[] = [
  {
    key: 'star-swarm', name: 'Star swarm', category: 'stars', rule: 'nonzero',
    build: (r) => cluster(r, { count: 140, strays: 16, shapes: ['star'], size: [0.022, 0.028], sigma: [0.13, 0.16] }),
  },
  {
    key: 'stars-spiral', name: 'Stars spiral', category: 'stars', rule: 'evenodd',
    build: (r) => {
      const pieces: Piece[] = []
      const end = Math.PI * 2 * 2.1
      for (let a = 0.9; a < end;) {
        const k = a / end
        const radius = 0.035 + 0.36 * k
        const size = 0.012 + 0.034 * k
        const wobble = gauss(r) * 0.018
        pieces.push({ shape: r() < 0.85 ? 'star' : 'sparkle', x: Math.cos(a) * (radius + wobble), y: Math.sin(a) * (radius + wobble) * 0.92, r: size * (0.75 + r() * 0.5), rot: r() * Math.PI })
        a += (size * 2.1) / radius
      }
      return pieces.concat(cloud(r, 18, ['star'], [0.006, 0.012], [0, 0], [0.22, 0.22]))
    },
  },
  {
    key: 'star-ring', name: 'Star ring', category: 'stars', rule: 'evenodd',
    build: (r) => Array.from({ length: 30 }, (_, i) => {
      const t = i / 30
      const a = -0.9 + t * Math.PI * 1.75
      const radius = 0.29 + gauss(r) * 0.03
      return { shape: 'star' as const, x: Math.cos(a) * radius, y: Math.sin(a) * radius, r: lerp(0.018, 0.05, (Math.sin(t * Math.PI) + r() * 0.4) / 1.4), rot: r() * Math.PI }
    }),
  },
  {
    key: 'shooting-stars', name: 'Shooting stars', category: 'stars', rule: 'evenodd',
    build: (r) => [
      ...trail(r, [[-0.46, 0.4], [-0.15, -0.15], [0.38, -0.34]], ['star'], 26, [0.008, 0.055]),
      ...trail(r, [[-0.4, 0.46], [0, 0.05], [0.42, -0.1]], ['star', 'dot'], 14, [0.006, 0.026], 0.03),
    ],
  },
  {
    key: 'galaxy', name: 'Two galaxies', category: 'stars', rule: 'evenodd',
    build: (r) => [
      ...cloud(r, 140, ['star'], [0.008, 0.026], [-0.16, -0.12], [0.1, 0.13]),
      ...cloud(r, 90, ['star'], [0.007, 0.022], [0.2, 0.2], [0.08, 0.07]),
      ...scatter(r, 14, ['star'], [0.008, 0.016], [0.95, 0.95]),
    ],
  },
  {
    key: 'stars-snow', name: 'Stars & snowflakes', category: 'stars', rule: 'evenodd',
    build: (r) => cloud(r, 42, ['star', 'pixel', 'snowflake', 'star'], [0.02, 0.06], [0.03, 0], [0.17, 0.2]),
  },
  {
    key: 'big-stars', name: 'Star confetti', category: 'stars', rule: 'nonzero',
    build: (r, aspect) => scatter(r, 26, ['star'], [0.04, 0.1], [Math.max(1, aspect) * 0.95, Math.max(1, 1 / aspect) * 0.95]),
  },
  {
    key: 'one-star', name: 'One star', category: 'stars', rule: 'nonzero', ownVariants: true,
    build: (r, _aspect, variant) => {
      if (variant === 1) return [{ shape: 'star', x: 0.02, y: 0.03, r: 0.38, rot: -0.22 }]
      if (variant === 2) {
        // A big star with a little constellation of small ones.
        const pieces: Piece[] = [{ shape: 'star', x: -0.06, y: 0.06, r: 0.3, rot: 0.08 }]
        const spots: [number, number, number][] = [[0.3, -0.3, 0.07], [0.36, -0.08, 0.04], [0.18, -0.4, 0.035], [0.34, 0.2, 0.05], [-0.36, -0.32, 0.04]]
        for (const [x, y, size] of spots) pieces.push({ shape: 'star', x, y, r: size, rot: (r() - 0.5) * 0.8 })
        return pieces
      }
      return [{ shape: 'star', x: 0, y: 0.03, r: 0.4, rot: 0 }]
    },
  },
  {
    key: 'star-orbit', name: 'Star orbit', category: 'stars', rule: 'nonzero',
    // Same-sized stars, evenly spaced, circling inward.
    build: (r) => {
      const pieces: Piece[] = []
      const end = Math.PI * 2 * 1.65
      for (let a = 0; a < end;) {
        const radius = 0.32 - 0.21 * (a / end)
        pieces.push({ shape: 'star', x: Math.cos(a - Math.PI / 2) * radius, y: Math.sin(a - Math.PI / 2) * radius, r: 0.036, rot: (r() - 0.5) * 0.6 })
        a += 0.165 / radius
      }
      return pieces
    },
  },
  {
    key: 'star-rows', name: 'Star rows', category: 'stars', rule: 'nonzero',
    // Loose rows across the whole panel, a few stars missing so it isn't a grid.
    build: (r, aspect) => {
      const hw = Math.max(1, aspect) / 2 - 0.05
      const hh = Math.max(1, 1 / aspect) / 2 - 0.06
      const pieces: Piece[] = []
      for (let y = -hh; y <= hh + 1e-6; y += 0.145) {
        for (let x = -hw + r() * 0.05; x <= hw; x += 0.11 + r() * 0.03) {
          if (r() < 0.14) continue
          pieces.push({ shape: 'star', x: x + gauss(r) * 0.012, y: y + gauss(r) * 0.018, r: lerp(0.019, 0.026, r()), rot: (r() - 0.5) * 0.7 })
        }
      }
      return pieces
    },
  },
  {
    key: 'star-sprinkle', name: 'Star sprinkle', category: 'stars', rule: 'nonzero',
    build: (r, aspect) => scatter(r, 48, ['star'], [0.016, 0.026], [Math.max(1, aspect) * 0.94, Math.max(1, 1 / aspect) * 0.94], [0, 0], 2.2),
  },
  {
    key: 'custom', name: 'Your words', category: 'words', rule: 'nonzero', ownVariants: true,
    build: (_r, _aspect, v, text) => customWords(text, v),
  },
  {
    key: 'studying', name: 'Stu(dying)', category: 'words', rule: 'nonzero', ownVariants: true,
    build: (_r, _aspect, v) => words(v, {
      lines: ['Stu(dying)'], fonts: [FONT.sans, FONT.mono, FONT.marker], size: 0.21, y: -0.08,
      extras: (v) => (v === 2 ? [star(-0.07, 0.17, 0.05, -0.2), star(0.06, 0.19, 0.037, 0.3)] : [star(0, 0.18, 0.065)]),
    }),
  },
  {
    key: 'ew', name: 'Ew.', category: 'words', rule: 'nonzero', ownVariants: true,
    build: (_r, _aspect, v) => words(v, { lines: ['Ew.'], fonts: [FONT.oldstyle, FONT.bubbly, FONT.poster], size: [0.68, 0.42, 0.5][v] }),
  },
  {
    key: 'too-sexy', name: 'Too sexy', category: 'words', rule: 'nonzero', ownVariants: true,
    build: (_r, _aspect, v) => words(v, { lines: ["I'M TOO", 'SEXY FOR', 'ALL THIS', 'STRESS.'], fonts: [FONT.heavy, FONT.poster, FONT.marker], size: v === 1 ? 0.19 : 0.16, leading: v === 1 ? 0.95 : 1.05 }),
  },
  {
    key: 'main-character', name: 'Main character', category: 'words', rule: 'nonzero', ownVariants: true,
    build: (_r, _aspect, v) => words(v, {
      lines: ['main', 'character', 'energy'], fonts: [FONT.fat, FONT.soft, FONT.poster], size: v === 2 ? 0.19 : 0.16, leading: 1,
      extras: () => [sparkle(0.3, -0.24, 0.04), sparkle(-0.31, 0.24, 0.03)],
    }),
  },
  {
    key: 'delulu', name: 'Delulu', category: 'words', rule: 'nonzero', ownVariants: true,
    build: (_r, _aspect, v) => words(v, { lines: ['delulu is', 'the solulu'], fonts: [FONT.script, FONT.heavy, FONT.soft], size: v === 1 ? 0.19 : 0.16, leading: v === 0 ? 1.25 : 1.05 }),
  },
  {
    key: 'its-giving', name: "It's giving", category: 'words', rule: 'nonzero', ownVariants: true,
    build: (_r, _aspect, v) => words(v, {
      lines: ["it's giving"], fonts: [FONT.soft, FONT.marker, FONT.pixel], size: v === 2 ? 0.09 : 0.17, y: 0.03,
      extras: () => [star(-0.24, -0.14, 0.04, -0.3), star(0.26, -0.12, 0.028, 0.2), star(0.03, -0.2, 0.02)],
    }),
  },
  {
    key: 'no-thoughts', name: 'No thoughts', category: 'words', rule: 'nonzero', ownVariants: true,
    build: (_r, _aspect, v) => words(v, { lines: ['no thoughts,', 'just vibes'], fonts: [FONT.mono, FONT.script, FONT.heavy], size: v === 2 ? 0.17 : 0.13, leading: v === 1 ? 1.35 : 1.15 }),
  },
  {
    key: 'touch-grass', name: 'Touch grass', category: 'words', rule: 'nonzero', ownVariants: true,
    build: (_r, _aspect, v) => words(v, { lines: ['TOUCH', 'GRASS.'], fonts: [FONT.poster, FONT.bubbly, FONT.heavy], size: v === 1 ? 0.19 : 0.25, leading: v === 1 ? 1.05 : 0.92 }),
  },
  {
    key: 'slay', name: 'Slay', category: 'words', rule: 'nonzero', ownVariants: true,
    build: (_r, _aspect, v) => words(v, {
      lines: ['slay.'], fonts: [FONT.didone, FONT.script, FONT.pixel], size: v === 2 ? 0.14 : 0.36,
      extras: () => [sparkle(0.33, -0.16, 0.05), sparkle(0.4, -0.06, 0.028)],
    }),
  },
  {
    key: 'pixel-spiral', name: 'Pixel spiral', category: 'pixel', rule: 'nonzero',
    build: () => [
      ...pixelSpiral(0.026, 2.6, 0.29),
      ...pixelSparks(0.026, [['cross', -0.34, -0.26], ['dot', 0.21, -0.34], ['box', 0.3, -0.25], ['plus', 0.33, 0.32], ['diamond', -0.28, 0.27], ['dot', -0.36, 0.08], ['dot', -0.31, 0.05]]),
    ],
  },
  {
    key: 'pixel-flower', name: 'Pixel flower', category: 'pixel', rule: 'nonzero', ownVariants: true,
    // 1: one flower · 2: mirrored · 3: a pair
    build: (_r, _aspect, v) => {
      const sparks = pixelSparks(0.026, [['cross', -0.36, 0.1], ['box', 0.28, -0.25], ['plus', 0.36, 0.2], ['dot', -0.27, -0.33], ['dot', -0.2, -0.27], ['diamond', -0.2, 0.36]])
      if (v === 2) return [...bitmap(PIXEL_FLOWER, 0.021, [-0.19, 0.06]), ...bitmap(PIXEL_FLOWER.map((row) => [...row].reverse().join('')), 0.021, [0.19, -0.05]), ...pixelSparks(0.026, [['cross', 0.3, 0.27], ['plus', -0.33, -0.27], ['dot', 0.36, -0.3]])]
      const pieces = [...bitmap(PIXEL_FLOWER, 0.03, [0, 0.02]), ...sparks]
      return v === 1 ? pieces.map((p) => ({ ...p, x: -p.x })) : pieces
    },
  },
  {
    key: 'pixel-heart', name: 'Pixel heart', category: 'pixel', rule: 'nonzero', ownVariants: true,
    // 1: solid · 2: mirrored sparkles · 3: an outline heart
    build: (_r, _aspect, v) => {
      const heart = v === 2 ? PIXEL_HEART_OUTLINE : PIXEL_HEART
      const pieces = [...bitmap(heart, 0.034, [0, 0]), ...pixelSparks(0.026, [['cross', 0.33, -0.27], ['plus', -0.33, -0.2], ['box', -0.3, 0.3], ['dot', 0.26, 0.24], ['dot', 0.31, 0.3], ['diamond', 0.05, -0.36]])]
      return v === 1 ? pieces.map((p) => ({ ...p, x: -p.x })) : pieces
    },
  },
  {
    key: 'heart-swarm', name: 'Heart swarm', category: 'hearts', rule: 'evenodd',
    build: (r) => stream(r, { count: 120, shapes: ['heart'], curve: [[0.42, -0.4], [-0.1, -0.2], [-0.1, 0.42]], size: [0.014, 0.042], spread: 0.12 }),
  },
  {
    key: 'heart-trail', name: 'Heart trail', category: 'hearts', rule: 'nonzero',
    build: (r) => trail(r, [[-0.44, 0.38], [0.05, 0.25], [0.3, -0.36]], ['heart'], 18, [0.015, 0.07], 0.03),
  },
  {
    key: 'one-heart', name: 'One heart', category: 'hearts', rule: 'nonzero', ownVariants: true,
    build: (_r, _aspect, variant) => {
      if (variant === 1) return [{ shape: 'heart', x: 0, y: 0, r: 0.36, rot: 0.26 }]
      if (variant === 2) return [{ shape: 'heart', x: -0.12, y: -0.06, r: 0.26, rot: -0.22 }, { shape: 'heart', x: 0.15, y: 0.1, r: 0.22, rot: 0.24 }]
      return [{ shape: 'heart', x: 0, y: 0, r: 0.38, rot: 0 }]
    },
  },
  {
    key: 'birds', name: 'Bird flock', category: 'nature', rule: 'nonzero',
    build: (r) => trail(r, [[-0.42, 0.32], [-0.05, 0.08], [0.38, -0.36]], ['bird'], 20, [0.085, 0.032], 0.08, true),
  },
  {
    key: 'leaves', name: 'Falling leaves', category: 'nature', rule: 'nonzero',
    build: (r) => scatter(r, 22, ['leaf'], [0.03, 0.065], [0.85, 0.9], [0.05, 0], 0.75),
  },
  {
    key: 'daisies', name: 'Daisy field', category: 'nature', rule: 'nonzero',
    build: (r, aspect) => scatter(r, 16, ['daisy'], [0.045, 0.09], [Math.max(1, aspect) * 0.9, Math.max(1, 1 / aspect) * 0.9]),
  },
  {
    key: 'moon', name: 'Moon & stars', category: 'nature', rule: 'nonzero',
    build: (r) => [{ shape: 'moon', x: -0.12, y: -0.08, r: 0.2, rot: -0.4 }, ...scatter(r, 22, ['star', 'sparkle'], [0.01, 0.03], [0.9, 0.9], [0, 0], 1.8).filter((p) => Math.hypot(p.x + 0.12, p.y + 0.08) > 0.26)],
  },
  {
    key: 'sparkle-burst', name: 'Sparkle burst', category: 'shapes', rule: 'nonzero', ownVariants: true,
    build: (r, _aspect, variant) => {
      // 1: eleven fine rays · 2: seven bold rays · 3: rays twisting into a swirl
      const rays = variant === 1 ? 7 : 11
      const grow = variant === 1 ? 1.6 : 1
      const twist = variant === 2 ? 0.55 : 0
      const pieces: Piece[] = [{ shape: 'sparkle', x: 0, y: 0, r: 0.09 * (variant === 1 ? 1.4 : 1), rot: 0 }]
      for (let i = 0; i < rays; i++) {
        const base = (i / rays) * Math.PI * 2 + r() * 0.3
        for (let k = 1; k <= 4; k++) {
          const a = base + twist * k
          const d = 0.08 + k * 0.085 * (variant === 1 ? 1.05 : 1) + gauss(r) * 0.01
          pieces.push({ shape: k % 2 ? 'sparkle' : 'dot', x: Math.cos(a) * d, y: Math.sin(a) * d, r: (0.03 - k * 0.005) * grow, rot: 0 })
        }
      }
      return pieces
    },
  },
  {
    key: 'polka', name: 'Polka dots', category: 'shapes', rule: 'nonzero', ownVariants: true,
    build: (r, aspect, variant) => {
      const pieces: Piece[] = []
      // 1: classic · 2: big and sparse · 3: tiny and dense
      const [step, radius] = variant === 1 ? [0.24, 0.08] : variant === 2 ? [0.075, 0.021] : [0.13, 0.04]
      const hw = Math.max(1, aspect) / 2 + step
      const hh = Math.max(1, 1 / aspect) / 2 + step
      const shift = r() * step
      for (let row = 0, y = -hh; y < hh; row++, y += step * 0.87) {
        for (let x = -hw + (row % 2 ? step / 2 : 0) + shift; x < hw; x += step) pieces.push({ shape: 'dot', x, y, r: radius, rot: 0 })
      }
      return pieces
    },
  },
  {
    key: 'confetti', name: 'Confetti', category: 'shapes', rule: 'nonzero',
    build: (r, aspect) => scatter(r, 60, ['dot', 'square', 'star', 'sparkle'], [0.015, 0.035], [Math.max(1, aspect), Math.max(1, 1 / aspect)], [0, 0], 1.3),
  },
  {
    key: 'stamp-portrait', name: 'Stamp, portrait', category: 'stamps', rule: 'nonzero', ownVariants: true,
    build: (_r, _aspect, variant) => stampVariant(variant, 0.3, 0.39),
  },
  {
    key: 'stamp-landscape', name: 'Stamp, landscape', category: 'stamps', rule: 'nonzero', ownVariants: true,
    build: (_r, _aspect, variant) => stampVariant(variant, 0.39, 0.3),
  },
  {
    key: 'stamp-square', name: 'Stamp, square', category: 'stamps', rule: 'nonzero', ownVariants: true,
    build: (_r, _aspect, variant) => stampVariant(variant, 0.36, 0.36),
  },
]

export const FRAME_BY_KEY = Object.fromEntries(FRAMES.map((f) => [f.key, f])) as Record<string, FrameDef>

// ---- Shape outlines, drawn once at radius 1 and placed with a matrix. ----

function starPath(points = 5, inner = 0.45): Path2D {
  const p = new Path2D()
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / points
    const d = i % 2 ? inner : 1
    if (i === 0) p.moveTo(Math.cos(a) * d, Math.sin(a) * d)
    else p.lineTo(Math.cos(a) * d, Math.sin(a) * d)
  }
  p.closePath()
  return p
}

function cells(list: [number, number][], size: number): Path2D {
  const p = new Path2D()
  for (const [cx, cy] of list) p.rect(cx * size - size / 2, cy * size - size / 2, size, size)
  return p
}

const SHAPES: Record<Exclude<Shape, 'stamp' | 'text'>, Path2D> = {
  star: starPath(),
  /** One pixel-art cell, a hair oversized so neighbours join without seams. */
  block: (() => { const p = new Path2D(); p.rect(-0.52, -0.52, 1.04, 1.04); return p })(),
  sparkle: (() => {
    const p = new Path2D()
    const k = 0.17
    p.moveTo(0, -1)
    p.quadraticCurveTo(k, -k, 1, 0)
    p.quadraticCurveTo(k, k, 0, 1)
    p.quadraticCurveTo(-k, k, -1, 0)
    p.quadraticCurveTo(-k, -k, 0, -1)
    p.closePath()
    return p
  })(),
  heart: (() => {
    const p = new Path2D()
    p.moveTo(0, 0.92)
    p.bezierCurveTo(-1.3, 0.05, -0.9, -1.1, 0, -0.48)
    p.bezierCurveTo(0.9, -1.1, 1.3, 0.05, 0, 0.92)
    p.closePath()
    return p
  })(),
  dot: (() => { const p = new Path2D(); p.arc(0, 0, 0.85, 0, Math.PI * 2); return p })(),
  square: (() => { const p = new Path2D(); p.roundRect(-0.6, -0.6, 1.2, 1.2, 0.18); return p })(),
  pixel: cells([[0, -2], [0, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [0, 1], [0, 2]], 0.4),
  snowflake: cells([[0, 0], [0, -1], [0, -2], [0, 1], [0, 2], [-1, 0], [-2, 0], [1, 0], [2, 0], [-2, -2], [2, -2], [-2, 2], [2, 2]], 0.36),
  bird: (() => {
    const p = new Path2D()
    p.moveTo(-1, -0.1)
    p.quadraticCurveTo(-0.5, -0.65, 0, 0.12)
    p.quadraticCurveTo(0.5, -0.65, 1, -0.1)
    p.quadraticCurveTo(0.5, -0.38, 0, 0.36)
    p.quadraticCurveTo(-0.5, -0.38, -1, -0.1)
    p.closePath()
    return p
  })(),
  leaf: (() => {
    const p = new Path2D()
    p.moveTo(0, -1)
    p.bezierCurveTo(0.75, -0.45, 0.6, 0.55, 0, 0.82)
    p.bezierCurveTo(-0.6, 0.55, -0.75, -0.45, 0, -1)
    p.closePath()
    p.rect(-0.05, 0.75, 0.1, 0.3)
    return p
  })(),
  daisy: (() => {
    const p = new Path2D()
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      p.ellipse(Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.4, 0.15, a, 0, Math.PI * 2)
    }
    p.arc(0, 0, 0.24, 0, Math.PI * 2)
    return p
  })(),
  moon: (() => {
    const p = new Path2D()
    p.arc(0, 0, 1, -Math.PI * 0.62, Math.PI * 0.62, true)
    p.arc(0.42, 0, 0.82, Math.PI * 0.68, -Math.PI * 0.68, false)
    p.closePath()
    return p
  })(),
}

/** Postage-stamp outline: a rectangle with semicircular bites along every edge. */
function stampPath(w: number, h: number): Path2D {
  const p = new Path2D()
  const bite = Math.min(w, h) * 0.045
  const edge = (x0: number, y0: number, x1: number, y1: number) => {
    const len = Math.hypot(x1 - x0, y1 - y0)
    const n = Math.max(2, Math.round(len / (bite * 3.2)))
    const dx = (x1 - x0) / len
    const dy = (y1 - y0) / len
    const step = len / n
    for (let i = 0; i < n; i++) {
      const mid = step * (i + 0.5)
      const cx = x0 + dx * mid
      const cy = y0 + dy * mid
      p.lineTo(cx - dx * bite, cy - dy * bite)
      const a = Math.atan2(dy, dx)
      p.arc(cx, cy, bite, a + Math.PI, a, true)
    }
    p.lineTo(x1, y1)
  }
  p.moveTo(-w, -h)
  edge(-w, -h, w, -h)
  edge(w, -h, w, h)
  edge(w, h, -w, h)
  edge(-w, h, -w, -h)
  p.closePath()
  return p
}

export interface Placement {
  /** Pattern offset from the panel centre, in units. */
  x: number
  y: number
  scale: number
}

export const DEFAULT_PLACEMENT: Placement = { x: 0, y: 0, scale: 1 }

function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Variants 0–2 re-roll the pattern and mirror it, so "1 · 2 · 3" feel genuinely different. */
export function piecesFor(key: string, variant: number, aspect: number, text = ''): Piece[] {
  const def = FRAME_BY_KEY[key] ?? FRAMES[0]
  const pieces = def.build(seeded(hash(key) + variant * 7919), aspect, variant, text)
  if (def.ownVariants) return pieces
  if (variant === 1) return pieces.map((p) => ({ ...p, x: -p.x, rot: -p.rot }))
  if (variant === 2) return pieces.map((p) => ({ ...p, x: -p.x, y: -p.y }))
  return pieces
}

/** The whole pattern as one path on a W × H panel. */
const fontAt = (css: string, px: number) => css.replace('1px', `${px}px`)

/**
 * Fills a frame's pieces onto `g` in its current fill style: shapes as one path, then any words.
 * Text that would run past its `fit` width shrinks the whole frame, so words never fall off the panel.
 */
export function paintPattern(g: CanvasRenderingContext2D, pieces: Piece[], W: number, H: number, place: Placement = DEFAULT_PLACEMENT, rule: CanvasFillRule = 'nonzero') {
  const short = Math.min(W, H)
  let unit = short * place.scale
  const texts = pieces.filter((p) => p.shape === 'text' && p.text && p.font)
  if (texts.length) {
    const across = W / short
    g.save()
    let shrink = 1
    for (const p of texts) {
      g.font = fontAt(p.font!, 100)
      const width = (g.measureText(p.text!).width / 100) * p.r
      if (p.fit && width > p.fit * across) shrink = Math.min(shrink, (p.fit * across) / width)
    }
    g.restore()
    unit *= shrink
  }
  const cx = W / 2 + place.x * short
  const cy = H / 2 + place.y * short
  const path = new Path2D()
  for (const p of pieces) {
    if (p.shape === 'text') continue
    const m = new DOMMatrix().translate(cx + p.x * unit, cy + p.y * unit).rotate((p.rot * 180) / Math.PI)
    if (p.shape === 'stamp') {
      path.addPath(stampPath((p.w ?? 0.3) * unit, (p.h ?? 0.4) * unit), m)
    } else {
      path.addPath(SHAPES[p.shape], m.scale(p.r * unit))
    }
  }
  g.fill(path, rule)
  for (const p of texts) {
    g.save()
    g.translate(cx + p.x * unit, cy + p.y * unit)
    g.rotate(p.rot)
    g.font = fontAt(p.font!, p.r * unit)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(p.text!, 0, 0)
    g.restore()
  }
}
