import { describe, it, expect } from 'vitest'
import { isOsShortcutModifier } from '../../../app/utils/shortcuts'

const mods = (m: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }>) => ({
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...m,
})

describe('isOsShortcutModifier', () => {
  describe('macOS: Ctrl is the OS modifier', () => {
    it('accepts Ctrl alone', () => {
      expect(isOsShortcutModifier(mods({ ctrlKey: true }), true)).toBe(true)
    })

    it('rejects Cmd, which belongs to the browser and text editing (Cmd+Z undo)', () => {
      expect(isOsShortcutModifier(mods({ metaKey: true }), true)).toBe(false)
    })

    it('rejects Alt/Option and any chord mixing in Cmd or Alt', () => {
      expect(isOsShortcutModifier(mods({ altKey: true }), true)).toBe(false)
      expect(isOsShortcutModifier(mods({ ctrlKey: true, metaKey: true }), true)).toBe(false)
      expect(isOsShortcutModifier(mods({ ctrlKey: true, altKey: true }), true)).toBe(false)
    })
  })

  describe('Windows/Linux: Alt is the OS modifier', () => {
    it('accepts Alt alone', () => {
      expect(isOsShortcutModifier(mods({ altKey: true }), false)).toBe(true)
    })

    it('rejects Ctrl, which belongs to the browser and text editing (Ctrl+Z undo)', () => {
      expect(isOsShortcutModifier(mods({ ctrlKey: true }), false)).toBe(false)
    })

    it('rejects Meta and any chord mixing in Ctrl or Meta', () => {
      expect(isOsShortcutModifier(mods({ metaKey: true }), false)).toBe(false)
      expect(isOsShortcutModifier(mods({ altKey: true, ctrlKey: true }), false)).toBe(false)
      expect(isOsShortcutModifier(mods({ altKey: true, metaKey: true }), false)).toBe(false)
    })
  })

  it('rejects no modifier at all', () => {
    expect(isOsShortcutModifier(mods({}), true)).toBe(false)
    expect(isOsShortcutModifier(mods({}), false)).toBe(false)
  })
})
