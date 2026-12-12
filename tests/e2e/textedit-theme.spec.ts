import { test, expect, type Page, type Locator } from '@playwright/test'
import { seedBooted } from './helpers/boot'

// TextEdit used to hardcode a white page and a light grey toolbar, so the dark
// themes drew their light text on white. Every surface is checked from real
// pixels: several of them are translucent, so no computed style holds the
// colour the user ends up seeing.

// Matches THEME_IDS; duplicated so specs stay decoupled from app source (see
// helpers/boot.ts).
const THEMES = [
  { id: 'oldschool-light', dark: false },
  { id: 'oldschool-dark', dark: true },
  { id: 'glassmorphic-light', dark: false },
  { id: 'glassmorphic-dark', dark: true },
  { id: 'retro-95', dark: false },
] as const

type Rgb = [number, number, number]

/** The rendered colour of one pixel of an element, measured from its top left corner. */
async function pixelAt(page: Page, target: Locator, x: number, y: number): Promise<Rgb> {
  const shot = (await target.screenshot()).toString('base64')
  return page.evaluate(
    async ({ data, x, y }) => {
      const img = new Image()
      img.src = `data:image/png;base64,${data}`
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0)
      return Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3)) as [number, number, number]
    },
    { data: shot, x, y },
  )
}

/** An element's text colour. Every colour read here is a plain token, so it computes to rgb(). */
async function textColour(target: Locator): Promise<Rgb> {
  const value = await target.evaluate((el) => getComputedStyle(el).color)
  const parts = value.match(/[\d.]+/g)
  if (!value.startsWith('rgb') || !parts || parts.length < 3) throw new Error(`Unexpected colour: ${value}`)
  return [Number(parts[0]), Number(parts[1]), Number(parts[2])]
}

/** WCAG relative luminance: 0 is black, 1 is white. */
function luminance([r, g, b]: Rgb): number {
  const channel = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

/** WCAG contrast ratio, from 1 (the same colour) to 21 (black on white). */
function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

for (const theme of THEMES) {
  test(`TextEdit's page, toolbar and menus are readable in ${theme.id}`, async ({ page }) => {
    await seedBooted(page)
    await page.goto('/')
    await expect(page.locator('.clock')).not.toHaveText('')
    // Before the window opens, so nothing is caught mid-transition.
    await page.evaluate((id) => document.documentElement.setAttribute('data-theme', id), theme.id)
    await page.locator('.desktop-icon .icon-button[title="TextEdit"]').dblclick({ force: true })

    const textEdit = page.locator('.os-window')
    const editor = textEdit.locator('.editor')
    await editor.click()
    await page.keyboard.type('Readable')
    // Off the toolbar, so no button is sampled in its hover state.
    await page.mouse.move(2, 2)

    const sizeMenu = textEdit.locator('.size-selector')
    const menuHeight = (await sizeMenu.boundingBox())!.height
    // Each sample point is inside the surface's padding: clear of its border
    // and of any text.
    const surfaces = [
      { name: 'page', text: editor, background: await pixelAt(page, editor, 4, 4) },
      {
        name: 'toolbar',
        text: textEdit.locator('.toolbar button[title^="Italic"]'),
        background: await pixelAt(page, textEdit.locator('.toolbar'), 4, 4),
      },
      { name: 'size menu', text: sizeMenu, background: await pixelAt(page, sizeMenu, 4, Math.round(menuHeight / 2)) },
    ]

    for (const surface of surfaces) {
      const ratio = contrast(await textColour(surface.text), surface.background)
      // WCAG AA for body text.
      expect(ratio, `${surface.name}: text against rgb(${surface.background})`).toBeGreaterThanOrEqual(4.5)
      if (theme.dark) {
        expect(luminance(surface.background), `${surface.name} is dark: rgb(${surface.background})`).toBeLessThan(0.2)
      }
    }

    if (theme.id === 'retro-95') {
      // Flat silver, like the rest of the theme's chrome.
      expect(surfaces[1]!.background).toEqual([0xc0, 0xc0, 0xc0])
    }
  })
}
