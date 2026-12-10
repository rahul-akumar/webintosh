/**
 * Registers the offline service worker (public/sw.js).
 *
 * Gated to production builds and Playwright (`navigator.webdriver`) so local
 * dev stays SW-free - a service worker intercepting fetches would fight with
 * Vite's HMR websocket/module reloads during `vite` dev.
 */
export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return
  if (!(import.meta.env.PROD || navigator.webdriver)) return

  const base = import.meta.env.BASE_URL
  navigator.serviceWorker.register(`${base}sw.js`, { scope: base })
}
