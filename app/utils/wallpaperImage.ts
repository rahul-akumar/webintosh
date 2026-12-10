/**
 * Prepare an uploaded image for use as the wallpaper.
 *
 * The wallpaper is saved with the session in localStorage, which holds about
 * 5 MB per site. A phone photo as a data URL can exceed that on its own, and
 * a failed save used to lose every later change too. A wallpaper never needs
 * more pixels than a large display, so photos are scaled down and re-encoded
 * as JPEG, which typically brings them well under 1 MB.
 */

/** Longest side kept: covers a 1440p display at full resolution. */
const MAX_SIDE = 2560
const JPEG_QUALITY = 0.85
/** Images already this small and within MAX_SIDE are kept as-is. */
const KEEP_ORIGINAL_BYTES = 512 * 1024

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

export async function wallpaperDataUrl(file: File): Promise<string> {
  // Re-encoding would drop a GIF's animation; keep it and let the save
  // fallback handle one that is too large.
  if (file.type === 'image/gif') return readAsDataUrl(file)

  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    if (scale === 1 && file.size <= KEEP_ORIGINAL_BYTES) return readAsDataUrl(file)

    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return readAsDataUrl(file)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY)
  } finally {
    bitmap.close()
  }
}
