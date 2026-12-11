import { test, expect, type Page, type CDPSession, type Locator } from '@playwright/test'
import { seedBooted } from './helpers/boot'

// A drag must end when the button comes up, even when the page never sees
// the release: another app took focus, or a native menu swallowed it. These
// tests drive Chrome's real input (CDP), which can report a move with no
// button held and no release before it - exactly what the page gets when the
// user comes back after letting go elsewhere. Playwright's own mouse always
// pairs a press with its release.

test.beforeEach(async ({ page }) => {
  await seedBooted(page)
  await page.goto('/')
  await expect(page.locator('.clock')).not.toHaveText('')
})

type Button = 'left' | 'middle' | 'none'
const BUTTONS: Record<Button, number> = { left: 1, middle: 4, none: 0 }

function mouse(cdp: CDPSession) {
  const send = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', x: number, y: number, button: Button, held: Button) =>
    cdp.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: BUTTONS[held], clickCount: 1 })
  return {
    press: (x: number, y: number, button: Button = 'left') => send('mousePressed', x, y, button, button),
    moveHolding: (x: number, y: number, button: Button = 'left') => send('mouseMoved', x, y, button, button),
    /** A move after the button came up out of the page's sight. */
    moveReleased: (x: number, y: number) => send('mouseMoved', x, y, 'none', 'none'),
    release: (x: number, y: number, button: Button = 'left') => send('mouseReleased', x, y, button, 'none'),
  }
}

async function openTextEdit(page: Page): Promise<Locator> {
  await page.locator('.desktop-icon .icon-button[title="TextEdit"]').dblclick({ force: true })
  const win = page.locator('.os-window').first()
  await expect(win).toBeVisible()
  // Let the open animation finish, so boxes are final.
  await win.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))))
  return win
}

async function center(locator: Locator) {
  const box = (await locator.boundingBox())!
  return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }
}

test('a window stops following the pointer once the button is up, even with no release seen', async ({ page }) => {
  const win = await openTextEdit(page)
  const m = mouse(await page.context().newCDPSession(page))
  const start = await center(win.locator('.os-window-header'))

  await m.press(start.x, start.y)
  await m.moveHolding(start.x + 40, start.y + 30)
  const dropped = await win.boundingBox()

  await m.moveReleased(start.x + 240, start.y + 180)
  await m.moveReleased(start.x + 300, start.y + 200)
  expect(await win.boundingBox()).toEqual(dropped)
})

test('a resize stops once the button is up, even with no release seen', async ({ page }) => {
  const win = await openTextEdit(page)
  const m = mouse(await page.context().newCDPSession(page))
  const handle = (await win.locator('.handle-e').boundingBox())!
  const edge = { x: Math.round(handle.x + 2), y: Math.round(handle.y + handle.height / 2) }
  const before = (await win.boundingBox())!

  await m.press(edge.x, edge.y)
  await m.moveHolding(edge.x + 40, edge.y)
  const resized = (await win.boundingBox())!
  expect(resized.width).toBe(before.width + 40)

  await m.moveReleased(edge.x + 200, edge.y)
  expect(await win.boundingBox()).toEqual(resized)
})

test('switching away mid-drag stops the drag and drops its snap preview', async ({ page }) => {
  const win = await openTextEdit(page)
  const m = mouse(await page.context().newCDPSession(page))
  const start = await center(win.locator('.os-window-header'))

  await m.press(start.x, start.y)
  await m.moveHolding(start.x - 20, start.y + 20)
  await m.moveHolding(2, 300) // into the left-edge snap zone
  await expect(page.locator('.snap-preview')).toBeVisible()
  const before = await win.boundingBox()

  // Another app takes focus (headless pages never lose it on their own).
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(page.locator('.snap-preview')).toHaveCount(0)

  // Back in the page with the button still down: no drag is left to resume.
  await m.moveHolding(400, 400)
  await m.release(400, 400)
  await page.waitForTimeout(400) // a snap would animate in this long
  expect(await win.boundingBox()).toEqual(before)
})

test('only the main button drags a window', async ({ page }) => {
  const win = await openTextEdit(page)
  const m = mouse(await page.context().newCDPSession(page))
  const start = await center(win.locator('.os-window-header'))
  const before = await win.boundingBox()

  await m.press(start.x, start.y, 'middle')
  await m.moveHolding(start.x + 80, start.y + 60, 'middle')
  await m.release(start.x + 80, start.y + 60, 'middle')
  expect(await win.boundingBox()).toEqual(before)
})

test('a desktop icon stops following the pointer once the button is up', async ({ page }) => {
  const icon = page.locator('.desktop-icon').last()
  const m = mouse(await page.context().newCDPSession(page))
  const start = await center(icon)

  await m.press(start.x, start.y)
  await m.moveHolding(start.x + 40, start.y + 40)
  const dropped = await icon.boundingBox()

  await m.moveReleased(start.x + 300, start.y + 200)
  expect(await icon.boundingBox()).toEqual(dropped)
})

test('switching away mid-drag stops a desktop icon drag', async ({ page }) => {
  const icon = page.locator('.desktop-icon').last()
  const m = mouse(await page.context().newCDPSession(page))
  const start = await center(icon)

  await m.press(start.x, start.y)
  await m.moveHolding(start.x + 40, start.y + 40)
  const dropped = await icon.boundingBox()

  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await m.moveHolding(start.x + 300, start.y + 200)
  await m.release(start.x + 300, start.y + 200)
  expect(await icon.boundingBox()).toEqual(dropped)
})
