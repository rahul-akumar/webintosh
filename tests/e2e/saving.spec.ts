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

test('a large uploaded photo is kept as the wallpaper across a reload', async ({ page }) => {
  // A 12-megapixel photo whose noise defeats compression: several MB as a
  // file, more than localStorage can hold as a data URL.
  const photo = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 4032
    canvas.height = 3024
    const ctx = canvas.getContext('2d')!
    const img = ctx.createImageData(canvas.width, canvas.height)
    for (let i = 0; i < img.data.length; i++) img.data[i] = (i & 3) === 3 ? 255 : Math.random() * 256
    ctx.putImageData(img, 0, 0)
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.95))
    const bytes = new Uint8Array(await blob.arrayBuffer())
    let binary = ''
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    return btoa(binary)
  })
  const buffer = Buffer.from(photo, 'base64')
  expect(buffer.length).toBeGreaterThan(4 * 1024 * 1024)

  await page.locator('.desktop-icon', { hasText: 'System Settings' }).first().dblclick()
  await page.locator('input.file-input').setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer })

  const savedWallpaper = () =>
    page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').wallpaper?.value ?? '', SESSION_KEY)
  await expect.poll(savedWallpaper).toMatch(/^data:image\/jpeg;base64,/)
  await expect(page.locator('.notification')).toHaveCount(0)

  await page.reload()
  await waitForMounted(page)
  const shown = await page.evaluate(() =>
    Array.from(document.querySelectorAll('*')).some((el) => getComputedStyle(el).backgroundImage.startsWith('url("data:image/jpeg')),
  )
  expect(shown).toBe(true)
})
