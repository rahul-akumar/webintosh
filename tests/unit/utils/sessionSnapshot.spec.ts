/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import { parseSession, parseSettings } from '../../../app/utils/sessionSnapshot'
import { THEME_IDS } from '../../../app/constants/themes'

// Read from disk (relative to the repo root, where Vitest runs): Vitest
// stubs CSS imports, even with ?raw.
const themesCss = readFileSync('app/assets/css/themes.css', 'utf8')

const opts = { isKnownApp: (id: string) => ['finder', 'textedit'].includes(id) }

const rect = { x: 100, y: 80, width: 520, height: 360 }
const win = (o: Record<string, unknown> = {}) => ({
  id: 1,
  title: 'Finder',
  kind: 'app',
  rect,
  zIndex: 101,
  appId: 'finder',
  displayState: 'normal',
  ...o,
})
const parse = (data: unknown) => parseSession(typeof data === 'string' ? data : JSON.stringify(data), opts)

describe('parseSession', () => {
  it('returns an empty session for no data, bad JSON, or a non-object', () => {
    for (const raw of [null, '{"windows":[{"id":1,', '42', '"text"', 'null', '[]']) {
      expect(parseSession(raw, opts)).toEqual({ windows: [], nextWindowId: 1, theme: null, wallpaper: null })
    }
  })

  it('keeps a valid window with its saved fields', () => {
    const { windows } = parse({
      windows: [win({ id: 3, resizable: false, displayState: 'maximized', lastNormalRect: rect })],
    })
    expect(windows).toEqual([
      expect.objectContaining({
        id: 3,
        title: 'Finder',
        kind: 'app',
        rect,
        appId: 'finder',
        resizable: false,
        minimizable: true,
        displayState: 'maximized',
        lastNormalRect: rect,
      }),
    ])
  })

  it('drops only the broken windows and keeps the rest', () => {
    const { windows } = parse({
      windows: [
        null,
        'Finder',
        win({ id: 2, rect: undefined }),
        win({ id: 3, rect: { x: null, y: '80', width: 520, height: 360 } }),
        win({ id: 4, rect: { ...rect, width: 0 } }),
        win({ id: 5, id_: 'x', rect: { ...rect, x: Infinity } }),
        win({ id: 0 }),
        win({ id: 1.5 }),
        win({ id: '6' }),
        win({ id: 7, appId: 'chess' }),
        win({ id: 8 }),
      ],
    })
    expect(windows.map((w) => w.id)).toEqual([8])
  })

  it('keeps an app state object and drops anything else in its place', () => {
    const { windows } = parse({
      windows: [
        win({ id: 1, appState: { html: '<b>hi</b>' } }),
        win({ id: 2, appState: '<b>hi</b>' }),
        win({ id: 3, appState: ['<b>hi</b>'] }),
        win({ id: 4, appState: null }),
      ],
    })
    expect(windows.map((w) => w.appState)).toEqual([{ html: '<b>hi</b>' }, undefined, undefined, undefined])
  })

  it('keeps the first of two windows with the same id', () => {
    const { windows } = parse({ windows: [win({ id: 2, title: 'A' }), win({ id: 2, title: 'B' })] })
    expect(windows.map((w) => w.title)).toEqual(['A'])
  })

  it('raises nextWindowId past every restored id', () => {
    expect(parse({ windows: [win({ id: 5 })], nextWindowId: 1 }).nextWindowId).toBe(6)
    expect(parse({ windows: [win({ id: 5 })], nextWindowId: 9 }).nextWindowId).toBe(9)
    expect(parse({ windows: [win({ id: 5 })], nextWindowId: 'x' }).nextWindowId).toBe(6)
  })

  it('migrates legacy minimized/maximized booleans and defaults bad enums', () => {
    const [a, b, c] = parse({
      windows: [
        win({ id: 1, displayState: undefined, minimized: true }),
        win({ id: 2, displayState: undefined, maximized: true }),
        win({ id: 3, displayState: 'floating', kind: 'widget', resizable: 'yes' }),
      ],
    }).windows
    expect(a!.displayState).toBe('minimized')
    expect(b!.displayState).toBe('maximized')
    expect(c).toMatchObject({ displayState: 'normal', kind: 'app', resizable: true })
  })

  it('keeps snap state only when the zone is valid', () => {
    const pre = { x: 300, y: 100, width: 400, height: 300 }
    const [snapped, badZone] = parse({
      windows: [
        win({ id: 1, snapped: 'left', preSnapRect: pre }),
        win({ id: 2, snapped: 'diagonal', preSnapRect: pre }),
      ],
    }).windows
    expect(snapped).toMatchObject({ snapped: 'left', preSnapRect: pre })
    expect(badZone!.snapped).toBeUndefined()
    expect(badZone!.preSnapRect).toBeUndefined()
  })

  it('accepts only known themes', () => {
    expect(parse({ theme: 'retro-95' }).theme).toBe('retro-95')
    expect(parse({ theme: 'neon-2099' }).theme).toBeNull()
    expect(parse({ theme: 7 }).theme).toBeNull()
  })

  it('accepts only well-formed wallpapers', () => {
    expect(parse({ wallpaper: { type: 'image', value: '/w.jpg' } }).wallpaper).toEqual({ type: 'image', value: '/w.jpg' })
    for (const wallpaper of [{ type: 42 }, { type: 'image' }, { type: 'image', value: '' }, { type: 'hologram', value: 'x' }, 'x']) {
      expect(parse({ wallpaper }).wallpaper).toBeNull()
    }
  })
})

describe('parseSettings', () => {
  it('returns null when there are no usable settings', () => {
    for (const raw of [null, '', '{broken', '[]', '"text"', 'null']) {
      expect(parseSettings(raw)).toBeNull()
    }
  })

  it('keeps a known theme and a well-formed wallpaper', () => {
    expect(parseSettings(JSON.stringify({ theme: 'retro-95', wallpaper: { type: 'gif', value: '/a.gif' } }))).toEqual({
      theme: 'retro-95',
      wallpaper: { type: 'gif', value: '/a.gif' },
    })
  })

  it('nulls an unknown theme or a malformed wallpaper, field by field', () => {
    expect(parseSettings(JSON.stringify({ theme: 'aqua', wallpaper: { type: 'image', value: '/a.jpg' } }))).toEqual({
      theme: null,
      wallpaper: { type: 'image', value: '/a.jpg' },
    })
    expect(parseSettings(JSON.stringify({ theme: 'retro-95', wallpaper: { type: 'image', value: '' } }))).toEqual({
      theme: 'retro-95',
      wallpaper: null,
    })
  })
})

describe('THEME_IDS', () => {
  it('matches the [data-theme] blocks in themes.css', () => {
    const inCss = [...themesCss.matchAll(/\[data-theme="([^"]+)"\]/g)].map((m) => m[1])
    expect([...new Set(inCss)].sort()).toEqual([...THEME_IDS].sort())
  })
})
