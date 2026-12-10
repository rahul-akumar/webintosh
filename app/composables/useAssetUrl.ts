/**
 * Resolve a public/ asset path against the app's base URL, so the same path
 * works at '/' (dev, Vercel) and under a sub-path (GitHub Pages).
 * Absolute http(s) and data: URLs are returned unchanged.
 */
export function useAssetUrl(path?: string): string | undefined {
  if (!path) return undefined

  if (path.startsWith('http') || path.startsWith('data:')) {
    return path
  }

  const cleanPath = path.startsWith('/') ? path.slice(1) : path
  return `${import.meta.env.BASE_URL}${cleanPath}`
}
