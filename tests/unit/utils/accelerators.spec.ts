import { describe, it, expect, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { findAcceleratorItem, matchesAccelerator, pressedKey } from '../../../app/utils/accelerators'
import { getAppMenuTemplate, getSystemMenuTemplate } from '../../../app/components/os/menus'
import type { MenuEntry, MenuTemplate } from '../../../app/types/menu'

beforeEach(() => {
  setActivePinia(createPinia())
})

const key = (k: string, code: string, m: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) => ({
  key: k,
  code,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...m,
})

describe('matchesAccelerator', () => {
  const save = { key: 'S', alt: true }
  const saveAs = { key: 'S', alt: true, shift: true }

  it('takes Ctrl on macOS and Alt elsewhere', () => {
    expect(matchesAccelerator(save, key('s', 'KeyS', { ctrlKey: true }), true)).toBe(true)
    expect(matchesAccelerator(save, key('s', 'KeyS', { altKey: true }), false)).toBe(true)
    expect(matchesAccelerator(save, key('s', 'KeyS', { metaKey: true }), true)).toBe(false)
    expect(matchesAccelerator(save, key('s', 'KeyS', { ctrlKey: true }), false)).toBe(false)
  })

  it('tells Save from Save As by Shift', () => {
    const shifted = key('S', 'KeyS', { ctrlKey: true, shiftKey: true })
    expect(matchesAccelerator(save, shifted, true)).toBe(false)
    expect(matchesAccelerator(saveAs, shifted, true)).toBe(true)
    expect(matchesAccelerator(saveAs, key('s', 'KeyS', { ctrlKey: true }), true)).toBe(false)
  })

  it('reads digits and symbols from the key pressed, not the character Shift makes', () => {
    expect(pressedKey(key('&', 'Digit7'))).toBe('7')
    expect(pressedKey(key('}', 'BracketRight'))).toBe(']')
    expect(matchesAccelerator({ key: '7', alt: true, shift: true }, key('&', 'Digit7', { ctrlKey: true, shiftKey: true }), true)).toBe(true)
  })

  it('takes the Mac delete key (Backspace) for Delete', () => {
    expect(matchesAccelerator({ key: 'Delete', alt: true }, key('Backspace', 'Backspace', { ctrlKey: true }), true)).toBe(true)
  })

  it('never dispatches a native shortcut: the browser handles Copy and Undo', () => {
    expect(matchesAccelerator({ key: 'C', native: true }, key('c', 'KeyC', { metaKey: true }), true)).toBe(false)
    expect(matchesAccelerator({ key: 'C', native: true }, key('c', 'KeyC', { ctrlKey: true }), true)).toBe(false)
  })
})

describe('menu templates', () => {
  const templates = (): MenuTemplate[] => [
    getSystemMenuTemplate(),
    getAppMenuTemplate('finder'),
    getAppMenuTemplate('textedit'),
    getAppMenuTemplate('keystation'),
  ]

  const shortcuts = (entries: MenuEntry[]): string[] =>
    entries.flatMap((entry) => {
      if (entry.role === 'submenu') return shortcuts(entry.children)
      if (entry.role !== 'item' || !entry.accel?.alt || entry.accel.native) return []
      return [`${entry.accel.shift ? 'shift+' : ''}${entry.accel.key.toLowerCase()} (${entry.label})`]
    })

  it('give each shortcut to one item only', () => {
    for (const template of templates()) {
      const all = template.sections.flatMap((s) => shortcuts(s.entries))
      const keys = all.map((s) => s.split(' (')[0])
      const repeated = all.filter((_, i) => keys.indexOf(keys[i]) !== i || keys.lastIndexOf(keys[i]) !== i)
      expect(repeated, template.id).toEqual([])
    }
  })

  it("find TextEdit's Save, Save As and Open", () => {
    const textedit = getAppMenuTemplate('textedit')
    const find = (k: string, shiftKey = false) =>
      findAcceleratorItem(textedit, key(k, `Key${k.toUpperCase()}`, { ctrlKey: true, shiftKey }), true)?.command
    expect(find('s')).toBe('textedit.save')
    expect(find('S', true)).toBe('textedit.saveAs')
    expect(find('o')).toBe('textedit.open')
  })
})
