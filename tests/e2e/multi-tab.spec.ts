import { test, expect, type BrowserContext, type Page } from '@playwright/test'
import { seedBooted } from './helpers/boot'

// Several tabs share one localStorage. Settings (theme, wallpaper, desktop
// icons) are shared live; each tab keeps its own windows, and only the tab
// used last saves them.

// Matches STORAGE_KEYS.SESSION; duplicated so specs stay decoupled from app
// source (see helpers/boot.ts).
const SESSION_KEY = 'webintosh:session:v1'

async function openTab(context: BrowserContext): Promise<Page> {
  const page = await context.newPage()
  await seedBooted(page)
  await page.goto('/')
  await expect(page.locator('.clock')).not.toHaveText('')
  return page
}

async function openApp(page: Page, name: string) {
  await page.locator('.desktop-icon', { hasText: name }).first().dblclick()
  // Windows render in z-order, so a newly opened one is last.
  const win = page.locator('.os-window').last()
  await expect(win).toBeVisible()
  return win
}

/** Titles of the windows a fresh tab restores from storage. */
async function restoredTitles(context: BrowserContext): Promise<string[]> {
  const fresh = await openTab(context)
  const titles = await fresh.locator('.os-window-title').allTextContents()
  await fresh.close()
  return titles.map((t) => t.trim()).sort()
}

test('a theme or wallpaper changed in one tab shows in the others, and they do not undo it', async ({ context }) => {
  const a = await openTab(context)
  const b = await openTab(context)

  const settings = await openApp(a, 'System Settings')
  await settings.locator('.wallpaper-item.color[title="Green"]').click()
  await settings.locator('.nav-item', { hasText: 'Appearance' }).click()
  await settings.locator('.theme-option:has(.theme-preview.retro-95)').click()

  await expect(b.locator('html')).toHaveAttribute('data-theme', 'retro-95')
  await expect(b.locator('.os-wallpaper')).toHaveCSS('background-color', 'rgb(52, 199, 89)')

  // Window changes in the other tab save its layout, but not its settings.
  await openApp(b, 'Finder')
  await expect
    .poll(() => b.evaluate((key) => localStorage.getItem(key) ?? '', SESSION_KEY))
    .toContain('"title":"Finder"')
  const fresh = await openTab(context)
  await expect(fresh.locator('html')).toHaveAttribute('data-theme', 'retro-95')
  await expect(fresh.locator('.os-wallpaper')).toHaveCSS('background-color', 'rgb(52, 199, 89)')
})

test('Settings open in another tab follows a theme change', async ({ context }) => {
  const a = await openTab(context)
  const b = await openTab(context)
  const bSettings = await openApp(b, 'System Settings')
  await bSettings.locator('.nav-item', { hasText: 'Appearance' }).click()

  const aSettings = await openApp(a, 'System Settings')
  await aSettings.locator('.nav-item', { hasText: 'Appearance' }).click()
  await aSettings.locator('.theme-option:has(.theme-preview.oldschool-dark)').click()

  await expect(bSettings.locator('.theme-option.active .theme-preview')).toHaveClass(/oldschool-dark/)
})

test('each tab keeps its own windows, and the tab used last is the one restored', async ({ context }) => {
  const a = await openTab(context)
  const b = await openTab(context)

  await openApp(a, 'Finder')
  await openApp(b, 'TextEdit')
  // B keeps its own windows: A's Finder does not appear there.
  await expect(b.locator('.os-window')).toHaveCount(1)

  // A, now in the background, re-fits its windows to a new size, which
  // saves. It must not replace the layout of B, the tab used last.
  await a.setViewportSize({ width: 1000, height: 640 })
  await a.waitForTimeout(800) // past the resize and save debounces
  expect(await restoredTitles(context)).toEqual(['Untitled'])

  // Using A again makes its layout the saved one. The claim saves
  // synchronously on pointerdown, so there is nothing to poll for (and
  // polling a whole tab load could outlast the poll timeout under load).
  await a.locator('.os-desktop').click({ position: { x: 600, y: 400 } })
  expect(await restoredTitles(context)).toEqual(['Finder'])
})
