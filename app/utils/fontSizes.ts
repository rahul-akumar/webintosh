/**
 * Text sizes for the document editor, in CSS pixels.
 *
 * The browser's own size command only knows HTML's seven legacy sizes
 * (`<font size="1">` to `"7"`). The editor uses one of them as a marker and
 * rewrites it to the real size, so this file also knows what each is drawn at.
 */

/** The sizes the menu offers: the ones macOS TextEdit lists, up to 72. */
export const FONT_SIZES: readonly number[] = [9, 10, 11, 12, 13, 14, 18, 24, 36, 48, 64, 72]

/** What `<font size>` is drawn at, largest first. */
export const LEGACY_FONT_SIZES: readonly { size: string; px: number }[] = [
  { size: '7', px: 48 },
  { size: '6', px: 32 },
  { size: '5', px: 24 },
  { size: '4', px: 18 },
  { size: '3', px: 16 },
  { size: '2', px: 13 },
  { size: '1', px: 10 },
]

/** A computed size as the menu shows it: 18.6667 is 18.7, 14.0 is 14. */
export function roundFontSize(px: number): number {
  return Math.round(px * 10) / 10
}

/** The menu's choices: the listed sizes, plus the current one when it is not among them. */
export function fontSizeChoices(current: number): number[] {
  if (!(current > 0) || FONT_SIZES.includes(current)) return [...FONT_SIZES]
  return [...FONT_SIZES, current].sort((a, b) => a - b)
}

/** The next listed size above (1) or below (-1) the current one; the current one at either end. */
export function stepFontSize(current: number, direction: 1 | -1): number {
  const next =
    direction === 1
      ? FONT_SIZES.find((size) => size > current)
      : [...FONT_SIZES].reverse().find((size) => size < current)
  return next ?? current
}

/**
 * The legacy size to mark newly sized text with. The browser skips text that
 * is already drawn at the size it is asked for, so the marker must be a size
 * none of that text has.
 */
export function markerFontSize(sizesInUse: Iterable<number>): string {
  const used = new Set(Array.from(sizesInUse, Math.round))
  return (LEGACY_FONT_SIZES.find(({ px }) => !used.has(px)) ?? LEGACY_FONT_SIZES[0]!).size
}
