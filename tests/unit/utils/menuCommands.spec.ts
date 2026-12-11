import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { execute, registerForWindow } from '../../../app/utils/menuCommands'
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
