import { test, expect } from '@playwright/test'
import { seedBooted } from './helpers/boot'

// The saved session is untrusted input: anything accepted from it renders
// on the next boot. Broken entries must be dropped without losing the rest.

// Matches STORAGE_KEYS.SESSION; duplicated so specs stay decoupled from app
// source (see helpers/boot.ts).
const SESSION_KEY = 'webintosh:session:v1'

test('a corrupt saved session keeps its valid windows and leaves apps working', async ({ page }) => {
  await seedBooted(page)
  const session = {
    windows: [
      null,
      // A non-numeric rect used to break opening any app until storage was cleared.
      { id: 1, title: 'Broken', kind: 'blank', rect: { x: null, y: '80', width: 520, height: 360 }, zIndex: 101 },
      // Saved on a larger screen: far outside this viewport.
      { id: 2, title: 'Finder', kind: 'app', appId: 'finder', rect: { x: 5000, y: 4000, width: 520, height: 360 }, zIndex: 900, displayState: 'normal' },
    ],
    nextWindowId: 1,
    nextZ: 101,
    theme: 'neon-2099',
    wallpaper: { type: 42 },
  }
  await page.addInitScript(
    ([key, value]) => {
      // Seed once: the app rewrites the session after loading it.
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(key, value)
        sessionStorage.setItem('seeded', '1')
      }
    },
    [SESSION_KEY, JSON.stringify(session)] as const,
  )
  await page.goto('/')
  await expect(page.locator('.clock')).not.toHaveText('')

  // Unknown theme falls back to the default.
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'glassmorphic-light')

  // Only the valid window comes back, and inside the viewport.
  const windows = page.locator('.os-window')
  await expect(windows).toHaveCount(1)
  const finder = windows.first()
  await expect(finder.locator('.os-window-title')).toHaveText('Finder')
  const viewport = page.viewportSize()!
  const box = (await finder.boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)

  // Opening an app works, and the new window lands on top despite the stale
  // nextZ.
  await page.locator('.desktop-icon', { hasText: 'TextEdit' }).first().dblclick()
  const textEdit = page.locator('.os-window', { has: page.locator('.os-window-title', { hasText: 'Untitled' }) })
  await expect(textEdit.locator('.editor')).toBeVisible()
  await expect(textEdit).toHaveClass(/\bactive\b/)
  const z = async (el: typeof finder) => Number(await el.evaluate((e) => getComputedStyle(e).zIndex))
  expect(await z(textEdit)).toBeGreaterThan(await z(finder))
})
