/**
 * Theme ids, one per `[data-theme="<id>"]` block in app/assets/css/themes.css
 * (a unit test keeps the two in step). A saved session naming any other id
 * falls back to the default, since no styles would match it.
 */
export const THEME_IDS = [
  'oldschool-light',
  'oldschool-dark',
  'glassmorphic-light',
  'glassmorphic-dark',
  'retro-95',
] as const

export type ThemeId = (typeof THEME_IDS)[number]

export const DEFAULT_THEME: ThemeId = 'glassmorphic-light'

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && (THEME_IDS as readonly string[]).includes(value)
}
