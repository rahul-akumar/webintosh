import { test, expect, type Page } from '@playwright/test'
import { seedBooted } from './helpers/boot'

// The OS's window shortcuts take only the platform modifier: Ctrl on macOS,
// Alt elsewhere. The browser's own modifier (Cmd on macOS, Ctrl elsewhere)
// must reach the focused field untouched - it used to trigger Zoom and
// swallow the key, so undo did nothing in any text field.

test.beforeEach(async ({ page }) => {
  await seedBooted(page)
  await page.goto('/')
  await expect(page.locator('.clock')).not.toHaveText('')
})

async function platform(page: Page) {
  const isMac = await page.evaluate(() => /mac/i.test(navigator.platform))
  return {
    osModifier: isMac ? 'Control' : 'Alt',
    editingModifier: isMac ? 'Meta' : 'Control',
  }
}

async function openTextEdit(page: Page) {
  await page.locator('.desktop-icon', { hasText: 'TextEdit' }).first().dblclick()
  const win = page.locator('.os-window', { has: page.locator('.os-window-title', { hasText: 'Untitled' }) })
  await expect(win).toBeVisible()
  const editor = win.locator('.editor')
  await expect(editor).toBeVisible()
  // Windows scale in on open; measure only once that has settled. A
  // cancelled animation rejects \`finished\` with AbortError, which counts as
  // settled too.
  await win.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished.catch(() => {}))))
  return { win, editor }
}

test('the browser modifier + Z undoes typing in TextEdit instead of zooming the window', async ({ page }) => {
  const { editingModifier } = await platform(page)
  const { win, editor } = await openTextEdit(page)
  const before = await win.boundingBox()

  await editor.click()
  await page.keyboard.type('hello')
  await expect(editor).toHaveText('hello')

  await page.keyboard.press(`${editingModifier}+z`)

  await expect(editor).not.toHaveText('hello')
  // Give a would-be zoom animation time to run, then confirm the window
  // kept its size.
  await page.waitForTimeout(400)
  expect(await win.boundingBox()).toEqual(before)
})

test('no Cmd/Ctrl combo in a text field is claimed by the OS', async ({ page }) => {
  const { editingModifier } = await platform(page)
  const { win, editor } = await openTextEdit(page)
  await editor.click()

  // Record, after every handler has run, whether anything prevented the
  // browser's default for the key.
  await page.evaluate(() => {
    const w = window as unknown as { __prevented: string[] }
    w.__prevented = []
    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented) w.__prevented.push(e.key)
    })
  })

  // Window-shortcut keys, minus TextEdit's own formatting keys (B/I/U),
  // which it deliberately handles. N/W are left out: the browser reserves
  // Cmd/Ctrl+N and +W (new/close window) and never delivers them to pages.
  for (const key of ['m', 'z', '/', '`']) {
    await page.keyboard.press(`${editingModifier}+${key}`)
  }

  expect(await page.evaluate(() => (window as unknown as { __prevented: string[] }).__prevented)).toEqual([])
  await expect(win).toBeVisible()
  await expect(page.locator('.os-window')).toHaveCount(1)
})

test('the OS modifier + Z still zooms the focused window', async ({ page }) => {
  const { osModifier } = await platform(page)
  const { win } = await openTextEdit(page)
  const before = await win.boundingBox()

  await page.keyboard.press(`${osModifier}+z`)

  await expect.poll(async () => (await win.boundingBox())?.width).toBeGreaterThan(before!.width)
})
