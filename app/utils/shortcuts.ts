/**
 * Platform rules for the OS's own keyboard shortcuts (New Window, Close,
 * Minimize, Zoom, Cycle Windows, Show Shortcuts).
 *
 * They use one modifier per platform, chosen so the browser and text fields
 * keep theirs: Ctrl on macOS (Cmd belongs to the browser and to text
 * editing - Cmd+Z, Cmd+C), Alt elsewhere (Ctrl does the same job there).
 * The Shortcuts app and the menus' accelerator labels describe this rule.
 */

type ModifierState = Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey'>

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false
  return /mac/i.test(navigator.platform) || /mac/i.test(navigator.userAgent)
}

/**
 * True when exactly the platform's OS modifier is held (Shift is allowed,
 * for reversed variants). Any other modifier means the key combo belongs to
 * the browser or the focused field, so the OS must leave it alone.
 */
export function isOsShortcutModifier(e: ModifierState, isMac: boolean): boolean {
  return isMac
    ? e.ctrlKey && !e.metaKey && !e.altKey
    : e.altKey && !e.metaKey && !e.ctrlKey
}
