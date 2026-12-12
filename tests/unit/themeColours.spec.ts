import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

// Colours belong in app/assets/css/themes.css and nowhere else: a colour
// written into a component is invisible until a theme needs a different one
// (TextEdit's white page under the dark themes' light text was one).
//
// This reads the stylesheets from disk (relative to the repo root, where
// Vitest runs). It covers styles only. Colours that are data - the wallpaper
// catalogue, the accent choices - are the user's to pick, not the theme's.

/** Components that still hardcode colours. Cleaning one up means deleting its line. */
const NOT_YET_CLEAN = [
  'app/components/OsBootScreen.vue',
  'app/components/apps/Shortcuts/index.vue',
  'app/components/os/DesktopIcon.vue',
  'app/components/os/DockItem.vue',
  'app/components/os/Launcher.vue',
  'app/components/os/Shell.vue',
]

const COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|\b(?:white|black)\b/i

function filesUnder(dir: string, extension: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return filesUnder(path, extension)
    return entry.name.endsWith(extension) ? [path] : []
  })
}

/** The CSS a file holds: all of a stylesheet, the style blocks of a component. */
function cssOf(path: string): string {
  const source = readFileSync(path, 'utf8')
  if (path.endsWith('.css')) return source
  return [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n')
}

/** The values of a stylesheet's declarations that name a colour outright. */
function colourLiterals(css: string): string[] {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split(/[;{}]/)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.includes(':'))
    .filter((chunk) => COLOUR.test(chunk.slice(chunk.indexOf(':') + 1)))
}

describe('colourLiterals', () => {
  it('finds colours written out', () => {
    const css = `
      .a { color: #333; background: white; }
      .b { border: 1px solid rgba(0, 0, 0, 0.1); box-shadow: 0 0 0 3px hsl(210 100% 50%); }
    `
    expect(colourLiterals(css)).toHaveLength(4)
  })

  it('accepts tokens, mixes of tokens, keywords and comments', () => {
    const css = `
      /* was #fff */
      .a { color: var(--text-primary); white-space: nowrap; background: transparent; }
      .b { border-color: color-mix(in srgb, var(--color-primary) 30%, transparent); fill: currentColor; }
      .c:hover { box-shadow: var(--bevel-raised), var(--shadow-button); }
    `
    expect(colourLiterals(css)).toEqual([])
  })
})

describe('component styles', () => {
  const files = [
    ...filesUnder('app', '.vue'),
    ...filesUnder('app/assets/css', '.css').filter((path) => !path.endsWith('themes.css')),
  ]

  it('take their colours from the theme', () => {
    const offenders = files
      .filter((path) => colourLiterals(cssOf(path)).length > 0)
      .map((path) => path.split('\\').join('/'))
      .sort()
    expect(offenders).toEqual(NOT_YET_CLEAN)
  })
})
