import { test, expect } from '@playwright/test'
import { seedBooted } from './helpers/boot'

// The resize handles straddle the window's edge. The window used to clip
// them, so only their inner half could be pressed, and its rounded corners
// left almost nothing of the corner handles. Each case here presses just
// outside the window, where only the outer half of a handle can catch it.

test.beforeEach(async ({ page }) => {
  await seedBooted(page)
  await page.goto('/')
  await expect(page.locator('.clock')).not.toHaveText('')
})

const EDGES = [
  // [edge, x side, y side]: -1 left/top, 1 right/bottom, 0 middle
  ['e', 1, 0],
  ['w', -1, 0],
  ['n', 0, -1],
  ['s', 0, 1],
  ['ne', 1, -1],
  ['nw', -1, -1],
  ['se', 1, 1],
  ['sw', -1, 1],
] as const

for (const [edge, sx, sy] of EDGES) {
  test(`the ${edge} handle can be grabbed just outside the window`, async ({ page }) => {
    await page.locator('.desktop-icon .icon-button[title="TextEdit"]').dblclick({ force: true })
    const win = page.locator('.os-window').first()
    await expect(win).toBeVisible()
    await win.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))))
    const before = (await win.boundingBox())!

    // 2px outside the edge (or corner), at the middle of a side.
    const x = sx === 0 ? before.x + before.width / 2 : sx < 0 ? before.x - 2 : before.x + before.width + 2
    const y = sy === 0 ? before.y + before.height / 2 : sy < 0 ? before.y - 2 : before.y + before.height + 2
    const dx = -sx * 30 // inward, so no screen edge gets in the way
    const dy = -sy * 30

    await page.mouse.move(Math.round(x), Math.round(y))
    await page.mouse.down()
    await page.mouse.move(Math.round(x) + dx, Math.round(y) + dy, { steps: 5 })
    await page.mouse.up()

    const after = (await win.boundingBox())!
    expect(after.width).toBe(before.width - Math.abs(dx))
    expect(after.height).toBe(before.height - Math.abs(dy))
    expect(after.x).toBe(sx < 0 ? before.x + 30 : before.x)
    expect(after.y).toBe(sy < 0 ? before.y + 30 : before.y)
  })
}
