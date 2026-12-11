import type { Accelerator, MenuEntry, MenuItem, MenuTemplate } from '../types/menu'
import { isOsShortcutModifier } from './shortcuts'

type KeyEventLike = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>

// Keys read from their physical position: Shift changes what they type
// (Shift+7 is "&", Shift+= is "+"), so e.key would not match the menu.
const CODE_KEYS: Record<string, string> = {
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backquote: '`',
  Slash: '/',
  Backspace: 'delete',
  Delete: 'delete',
}

/** The pressed key, in the form menu accelerators name it (lowercase). */
export function pressedKey(e: Pick<KeyboardEvent, 'key' | 'code'>): string {
  const digit = /^Digit(\d)$/.exec(e.code)
  if (digit) return digit[1]!
  const named = CODE_KEYS[e.code]
  if (named) return named
  return e.key.toLowerCase()
}

/**
 * True when the key press is the accelerator. Only the OS's own shortcuts
 * (the platform modifier, see isOsShortcutModifier) are dispatched: native
 * ones (Copy, Paste, Undo) belong to the browser and the focused field.
 */
export function matchesAccelerator(a: Accelerator, e: KeyEventLike, isMac: boolean): boolean {
  if (a.native || !a.alt) return false
  if (!isOsShortcutModifier(e, isMac)) return false
  if (Boolean(a.shift) !== e.shiftKey) return false
  // Mac keyboards call Backspace "delete"; both name the same menu key.
  const key = a.key.toLowerCase()
  return pressedKey(e) === (key === 'backspace' ? 'delete' : key)
}

function findIn(entries: MenuEntry[], e: KeyEventLike, isMac: boolean): MenuItem | null {
  for (const entry of entries) {
    if (entry.visible === false) continue
    if (entry.role === 'item' && entry.accel && matchesAccelerator(entry.accel, e, isMac)) return entry
    if (entry.role === 'submenu') {
      const found = findIn(entry.children, e, isMac)
      if (found) return found
    }
  }
  return null
}

/** The menu item whose shortcut was pressed, if any. */
export function findAcceleratorItem(template: MenuTemplate, e: KeyEventLike, isMac: boolean): MenuItem | null {
  for (const section of template.sections) {
    const found = findIn(section.entries, e, isMac)
    if (found) return found
  }
  return null
}
