import { inject } from '@vercel/analytics'

const DEFAULT_GTAG_ID = 'G-1V0QJF0D55'

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

/**
 * Google Analytics (gtag.js). Production builds only, so local dev and e2e
 * runs never report traffic. VITE_GTAG_ID overrides the default property;
 * set it to an empty string to disable GA for a build.
 */
function initGtag(id: string): void {
  window.dataLayer = window.dataLayer ?? []
  window.gtag = function gtag() {
    // gtag.js reads the arguments object itself, not an array copy.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments)
  }
  window.gtag('js', new Date())
  window.gtag('config', id, { anonymize_ip: true })

  const script = document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`
  document.head.appendChild(script)
}

export function initAnalytics(): void {
  if (!import.meta.env.PROD) return

  // Vercel Web Analytics loads /_vercel/insights/script.js, which only
  // exists on Vercel deployments.
  if (__VERCEL__) inject({ mode: 'production' })

  const id = import.meta.env.VITE_GTAG_ID ?? DEFAULT_GTAG_ID
  if (id) initGtag(id)
}
