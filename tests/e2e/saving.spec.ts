import { test, expect, type Page } from '@playwright/test'
import { seedBooted } from './helpers/boot'

// Matches STORAGE_KEYS.SESSION; duplicated so specs stay decoupled from app
// source (see helpers/boot.ts).
const SESSION_KEY = 'webintosh:session:v1'

test.beforeEach(async ({ page }) => {
  await seedBooted(page)
  await page.goto('/')
  await expect(page.locator('.clock')).not.toHaveText('')
})

async function waitForMounted(page: Page) {
  await expect(page.locator('.clock')).not.toHaveText('')
}

/** Windows scale in when opened or restored; measure once that settles. */
async function settled(win: ReturnType<Page['locator']>) {
  await expect(win).toBeVisible()
  await win.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished.catch(() => {}))))
  return (await win.boundingBox())!
}

test('a window moved just before a reload stays where it was put', async ({ page }) => {
  await page.locator('.desktop-icon', { hasText: 'Finder' }).first().dblclick()
  const win = page.locator('.os-window').first()
  await settled(win)

  const header = (await win.locator('.os-window-header').boundingBox())!
  const start = { x: header.x + header.width / 2, y: header.y + header.height / 2 }
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(start.x + 150, start.y + 90, { steps: 8 })
  await page.mouse.up()
  const moved = (await win.boundingBox())!

  // Well inside the save debounce: only the save on page hide can keep it.
  await page.reload()
  await waitForMounted(page)
  const restored = await settled(page.locator('.os-window').first())
  expect({ x: restored.x, y: restored.y }).toEqual({ x: moved.x, y: moved.y })
})
