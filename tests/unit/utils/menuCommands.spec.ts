import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { canExecute, execute, isItemEnabled, register, registerForWindow } from '../../../app/utils/menuCommands'
import { Menu } from '../../../app/types/menu'
import { useOSStore } from '../../../app/stores/os'

beforeEach(() => {
  setActivePinia(createPinia())
  localStorage.clear()
})

describe('registerForWindow', () => {
  it('runs the handler of the focused window, not the last one registered', () => {
    const os = useOSStore()
    const a = os.openWindow({ title: 'A' })
    const b = os.openWindow({ title: 'B' })
    const saveA = vi.fn()
    const saveB = vi.fn()
    registerForWindow(a, { 'textedit.save': saveA })
    registerForWindow(b, { 'textedit.save': saveB })

    os.bringToFront(a)
    execute('textedit.save')
    expect(saveA).toHaveBeenCalledTimes(1)
    expect(saveB).not.toHaveBeenCalled()

    os.bringToFront(b)
    execute('textedit.save')
    expect(saveB).toHaveBeenCalledTimes(1)
  })

  it('does nothing once the focused window has unregistered', () => {
    const os = useOSStore()
    const a = os.openWindow({ title: 'A' })
    const save = vi.fn()
    const unregister = registerForWindow(a, { 'textedit.saveAs': save })
    unregister()

    os.bringToFront(a)
    execute('textedit.saveAs')
    expect(save).not.toHaveBeenCalled()
  })
})

describe('canExecute', () => {
  it('is true only for the focused window when the command is per window', () => {
    const os = useOSStore()
    const a = os.openWindow({ title: 'A' })
    const b = os.openWindow({ title: 'B' })
    const unregister = registerForWindow(a, { 'textedit.print': () => {} })

    os.bringToFront(a)
    expect(canExecute('textedit.print')).toBe(true)
    os.bringToFront(b)
    expect(canExecute('textedit.print')).toBe(false)
    unregister()
    os.bringToFront(a)
    expect(canExecute('textedit.print')).toBe(false)
  })

  it('greys out an item whose command nothing handles, or that has none', () => {
    register('system.showAbout', () => {})
    expect(isItemEnabled(Menu.item('about', 'About', { command: 'system.showAbout' }))).toBe(true)
    expect(isItemEnabled(Menu.item('about', 'About', { command: 'system.showAbout', enabled: false }))).toBe(false)
    expect(isItemEnabled(Menu.item('find', 'Find', { command: 'textedit.find' }))).toBe(false)
    expect(isItemEnabled(Menu.item('none', 'Nothing'))).toBe(false)
  })

  it("passes a menu item's arguments to the focused window's handler", () => {
    const os = useOSStore()
    const a = os.openWindow({ title: 'A' })
    const goTo = vi.fn()
    registerForWindow(a, { 'finder.goTo': goTo })
    os.bringToFront(a)
    execute('finder.goTo', { folder: 'music' })
    expect(goTo).toHaveBeenCalledWith({ folder: 'music' })
  })
})
