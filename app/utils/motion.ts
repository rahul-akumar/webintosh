/**
 * True when the system asks for less motion (macOS "Reduce motion", Windows
 * "Show animations" off). Read on each call, so turning the setting on or
 * off applies to the next window action without a reload.
 *
 * The CSS side reads the same setting through
 * `@media (prefers-reduced-motion: reduce)`.
 */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
