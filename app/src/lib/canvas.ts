export function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  return canvas
}

export function ctx2d(canvas: HTMLCanvasElement, willReadFrequently = false): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { willReadFrequently })
  if (!ctx) throw new Error('Canvas 2D is not available in this browser')
  return ctx
}

/** Seeded PRNG (mulberry32) so a shuffled layout renders identically at preview and export size. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Soft blur that works in every browser (Safari's canvas `filter` support is patchy):
 * shrink in halving steps, then scale back up with smoothing.
 */
export function softBlur(source: HTMLCanvasElement, factor: number): HTMLCanvasElement {
  let current = source
  let w = source.width
  let h = source.height
  const target = Math.max(1, factor)
  let shrunk = 1
  while (shrunk * 2 <= target && w > 2 && h > 2) {
    w = Math.max(1, Math.round(w / 2))
    h = Math.max(1, Math.round(h / 2))
    const next = makeCanvas(w, h)
    const g = ctx2d(next)
    g.imageSmoothingQuality = 'high'
    g.drawImage(current, 0, 0, w, h)
    current = next
    shrunk *= 2
  }
  const out = makeCanvas(source.width, source.height)
  const g = ctx2d(out)
  g.imageSmoothingQuality = 'high'
  g.drawImage(current, 0, 0, source.width, source.height)
  return out
}
