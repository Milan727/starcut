import { ctx2d, makeCanvas } from './canvas'

/** Longest edge we keep in memory; larger camera files are scaled down once on load. */
const MAX_EDGE = 4096

function looksLikeHeic(file: File): boolean {
  return /image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name)
}

async function decode(file: File): Promise<ImageBitmap> {
  if (looksLikeHeic(file)) {
    // Loaded on demand: the decoder is large and most uploads are JPEG/PNG.
    const { heicTo } = await import('heic-to')
    return heicTo({ blob: file, type: 'bitmap' })
  }
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch (error) {
    // Some HEIC files arrive with an empty type and no extension.
    const { isHeic, heicTo } = await import('heic-to')
    if (await isHeic(file)) return heicTo({ blob: file, type: 'bitmap' })
    throw error
  }
}

export async function loadPhoto(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await decode(file)
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  const canvas = makeCanvas(bitmap.width * scale, bitmap.height * scale)
  const g = ctx2d(canvas)
  g.imageSmoothingQuality = 'high'
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas
}

export function fileStem(file: File): string {
  return file.name.replace(/\.[^.]+$/, '') || 'photo'
}
