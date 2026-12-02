import { ctx2d, makeCanvas } from './canvas'

/**
 * Slider puzzle: the photo cut into a grid, the last tile (bottom right) left blank.
 * `order[position]` is the tile shown at that position; the solved order is 0, 1, 2, …
 */
export interface PuzzleGrid { cols: number; rows: number }

export interface Puzzle extends PuzzleGrid {
  order: number[]
  /** Colour of the blank tile, or 'none' to show every tile. */
  blank: string
}

export const GRIDS: PuzzleGrid[] = [
  { cols: 4, rows: 3 }, { cols: 3, rows: 4 }, { cols: 3, rows: 3 }, { cols: 4, rows: 4 }, { cols: 5, rows: 5 },
]

export const DEFAULT_PUZZLE: Omit<Puzzle, 'order'> = { cols: 3, rows: 4, blank: '#ffffff' }

export const solvedOrder = (g: PuzzleGrid) => Array.from({ length: g.cols * g.rows }, (_, i) => i)

export const isSolved = (order: number[]) => order.every((tile, i) => tile === i)

/** Swaps the tiles at two positions. */
export function swapTiles(order: number[], a: number, b: number): number[] {
  const next = order.slice()
  ;[next[a], next[b]] = [next[b], next[a]]
  return next
}

/**
 * Scrambles by sliding the blank around (never straight back), like shuffling a real slider puzzle,
 * so the result can always be solved by sliding.
 */
export function shuffleTiles(g: PuzzleGrid, random: () => number = Math.random): number[] {
  const count = g.cols * g.rows
  const blankTile = count - 1
  for (;;) {
    let order = solvedOrder(g)
    let hole = order.indexOf(blankTile)
    let previous = -1
    for (let step = 0; step < count * 25; step++) {
      const x = hole % g.cols
      const y = Math.floor(hole / g.cols)
      const moves = [
        x > 0 ? hole - 1 : -1, x < g.cols - 1 ? hole + 1 : -1,
        y > 0 ? hole - g.cols : -1, y < g.rows - 1 ? hole + g.cols : -1,
      ].filter((m) => m >= 0 && m !== previous)
      const next = moves[Math.floor(random() * moves.length)]
      order = swapTiles(order, hole, next)
      previous = hole
      hole = next
    }
    // Enough tiles out of place that it reads as scrambled.
    if (order.filter((tile, i) => tile !== i).length > count / 2) return order
  }
}

/** Pixel edges of a column/row, rounded so neighbouring tiles share an edge without seams. */
const edge = (i: number, n: number, size: number) => Math.round((i * size) / n)

/** The position under a point given as 0–1 of the puzzle's width and height. */
export function positionAt(g: PuzzleGrid, fx: number, fy: number): number {
  const x = Math.min(g.cols - 1, Math.max(0, Math.floor(fx * g.cols)))
  const y = Math.min(g.rows - 1, Math.max(0, Math.floor(fy * g.rows)))
  return y * g.cols + x
}

/** Where a position sits on a W × H puzzle, in pixels. */
export function slotRect(g: PuzzleGrid, pos: number, W: number, H: number) {
  const c = pos % g.cols
  const r = Math.floor(pos / g.cols)
  const x = edge(c, g.cols, W)
  const y = edge(r, g.rows, H)
  return { x, y, w: edge(c + 1, g.cols, W) - x, h: edge(r + 1, g.rows, H) - y }
}

/** A tile drawn away from its slot: being dragged, or gliding into place. `x`, `y` is its top-left in pixels. */
export interface TileMotion { pos: number; x: number; y: number; lifted?: boolean }

export interface DrawOptions {
  /** Outlined tile: the first pick of a tap-swap, or where a dragged tile would land. */
  selected?: number | null
  moving?: TileMotion[]
}

/** Paints the puzzle into `g`, which must be the photo's size. Moving tiles draw on top, lifted ones with a shadow. */
export function drawPuzzle(g: CanvasRenderingContext2D, photo: HTMLCanvasElement, puzzle: Puzzle, opts: DrawOptions = {}) {
  const W = photo.width
  const H = photo.height
  const { order, blank } = puzzle
  const blankTile = order.length - 1
  const moving = opts.moving ?? []
  const away = new Set(moving.map((m) => m.pos))
  const tile = (pos: number, x: number, y: number, w: number, h: number) => {
    const t = order[pos]
    if (t === blankTile && blank !== 'none') {
      g.fillStyle = blank
      g.fillRect(x, y, w, h)
      return
    }
    const s = slotRect(puzzle, t, W, H)
    g.drawImage(photo, s.x, s.y, s.w, s.h, x, y, w, h)
  }
  g.clearRect(0, 0, W, H)
  order.forEach((_, pos) => {
    const r = slotRect(puzzle, pos, W, H)
    if (away.has(pos)) {
      // The slot a tile has left: a soft hollow until something lands in it.
      g.fillStyle = 'rgba(20, 14, 10, 0.32)'
      g.fillRect(r.x, r.y, r.w, r.h)
    } else {
      tile(pos, r.x, r.y, r.w, r.h)
    }
  })
  const lw = Math.max(3, Math.min(W, H) * 0.008)
  if (opts.selected != null && opts.selected < order.length) {
    const r = slotRect(puzzle, opts.selected, W, H)
    g.strokeStyle = '#2f6bff'
    g.lineWidth = lw
    g.strokeRect(r.x + lw / 2, r.y + lw / 2, r.w - lw, r.h - lw)
  }
  for (const m of [...moving].sort((a, b) => Number(!!a.lifted) - Number(!!b.lifted))) {
    const r = slotRect(puzzle, m.pos, W, H)
    g.save()
    g.shadowColor = 'rgba(15, 10, 5, 0.45)'
    g.shadowBlur = Math.min(W, H) * (m.lifted ? 0.05 : 0.025)
    g.shadowOffsetY = Math.min(W, H) * (m.lifted ? 0.02 : 0.008)
    const grow = m.lifted ? 1.05 : 1
    const w = r.w * grow
    const h = r.h * grow
    g.fillStyle = '#000'
    g.fillRect(m.x - (w - r.w) / 2, m.y - (h - r.h) / 2, w, h)
    g.restore()
    tile(m.pos, m.x - (w - r.w) / 2, m.y - (h - r.h) / 2, w, h)
  }
}

/** The puzzle as a new canvas at the photo's size (for saving and small previews). */
export function composePuzzle(photo: HTMLCanvasElement, puzzle: Puzzle, selected: number | null = null): HTMLCanvasElement {
  const out = makeCanvas(photo.width, photo.height)
  drawPuzzle(ctx2d(out), photo, puzzle, { selected })
  return out
}
