import { test, expect, type Page, type Locator } from '@playwright/test'
import { seedBooted } from './helpers/boot'

// A TextEdit document lives in its window: its text and name come back
// after a reload, and go away when the window is closed. Menu commands act
// on the document being used.

// Matches STORAGE_KEYS.SESSION; duplicated so specs stay decoupled from app
// source (see helpers/boot.ts).
const SESSION_KEY = 'webintosh:session:v1'

async function boot(page: Page) {
  await seedBooted(page)
  await page.goto('/')
  await expect(page.locator('.clock')).not.toHaveText('')
}

async function reload(page: Page) {
  await page.reload()
  await expect(page.locator('.clock')).not.toHaveText('')
}

const docs = (page: Page) => page.locator('.os-window', { has: page.locator('.editor') })

/** The newest document, pinned by id: the DOM order follows the stacking order. */
async function newest(page: Page): Promise<Locator> {
  // Windows render in z-order, so a new one is last.
  const id = await docs(page).last().getAttribute('data-window-id')
  return page.locator(`.os-window[data-window-id="${id}"]`)
}

async function openTextEdit(page: Page): Promise<Locator> {
  const before = await docs(page).count()
  await page.locator('.desktop-icon .icon-button[title="TextEdit"]').dblclick({ force: true })
  await expect(docs(page)).toHaveCount(before + 1)
  return newest(page)
}

async function newDocument(page: Page): Promise<Locator> {
  const before = await docs(page).count()
  await menu(page, 'File', 'New')
  await expect(docs(page)).toHaveCount(before + 1)
  return newest(page)
}

async function menu(page: Page, section: string, item: string) {
  await page.locator('.menu-left').getByText(section, { exact: true }).click()
  await page.locator('.menu-dropdown').first().getByText(item, { exact: true }).click()
}

async function typeInto(win: Locator, text: string) {
  await win.locator('.editor').click()
  await win.page().keyboard.type(text)
}

async function saveAs(page: Page, win: Locator, name: string) {
  await win.locator('.editor').click()
  await menu(page, 'File', 'Save As…')
  const input = win.locator('.os-sheet input')
  await expect(input).toBeVisible()
  await input.fill(name)
  await input.press('Enter')
  await expect(win.locator('.os-window-title')).toHaveText(name)
}

/** Drags a window off the one under it, so both can be clicked. */
async function moveAside(win: Locator) {
  const header = await win.locator('.os-window-header').boundingBox()
  const page = win.page()
  await page.mouse.move(header!.x + header!.width / 2, header!.y + header!.height / 2)
  await page.mouse.down()
  await page.mouse.move(header!.x + header!.width / 2 + 500, header!.y + header!.height / 2 + 120, { steps: 5 })
  await page.mouse.up()
}

const editorHtml = (win: Locator) => win.locator('.editor').evaluate((el) => el.innerHTML)

test('a document keeps its text and formatting after a reload', async ({ page }) => {
  await boot(page)
  const win = await openTextEdit(page)
  await typeInto(win, 'Hello ')
  await win.locator('button[title="Bold (Cmd+B)"]').click()
  await page.keyboard.type('world')
  await win.locator('button[title="Bold (Cmd+B)"]').click()
  await page.keyboard.press('Enter')
  await win.locator('button[title="Bullet List"]').click()
  await page.keyboard.type('first item')
  // Formatting with no typing after it is kept too.
  await page.keyboard.press('Shift+Home')
  await win.locator('button[title="Italic (Cmd+I)"]').click()
  const html = await editorHtml(win)
  expect(html).toContain('<b>world</b>')
  expect(html).toContain('<li><i>first item</i></li>')

  await reload(page)
  await expect(docs(page)).toHaveCount(1)
  expect(await editorHtml(docs(page).first())).toBe(html)
})

test('a renamed document keeps its name and text after a reload', async ({ page }) => {
  await boot(page)
  const win = await openTextEdit(page)
  await typeInto(win, 'shopping list')
  await saveAs(page, win, 'Notes')

  await reload(page)
  const restored = docs(page).first()
  await expect(restored.locator('.os-window-title')).toHaveText('Notes')
  await expect(restored.locator('.editor')).toHaveText('shopping list')
  // The name is the document's own again, not just the window's.
  await restored.locator('.editor').click()
  await menu(page, 'File', 'Save As…')
  await expect(restored.locator('.os-sheet input')).toHaveValue('Notes')
})

test('each document keeps its own text', async ({ page }) => {
  await boot(page)
  const first = await openTextEdit(page)
  await typeInto(first, 'first document')
  const second = await newDocument(page)
  await typeInto(second, 'second document')

  await reload(page)
  await expect(docs(page)).toHaveCount(2)
  await expect(docs(page).locator('.editor')).toHaveText(['first document', 'second document'])
})

test("closing a document without saving discards its text", async ({ page }) => {
  await boot(page)
  const win = await openTextEdit(page)
  await typeInto(win, 'throwaway')
  await win.locator('.os-window-control.close').click()
  await win.locator('.os-sheet').getByRole('button', { name: 'Don’t Save', exact: true }).click()
  await expect(docs(page)).toHaveCount(0)

  await reload(page)
  await expect(docs(page)).toHaveCount(0)
  expect(await page.evaluate((key) => localStorage.getItem(key), SESSION_KEY)).not.toContain('throwaway')
  const reopened = await openTextEdit(page)
  await expect(reopened.locator('.editor')).toHaveText('')
})

test('File > Save As… names the document being used, not the newest one', async ({ page }) => {
  await boot(page)
  const first = await openTextEdit(page)
  const second = await newDocument(page)
  await moveAside(second)

  await saveAs(page, first, 'First')
  await expect(second.locator('.os-window-title')).toHaveText('Untitled')
  await expect(second.locator('.os-sheet')).toHaveCount(0)
})

test('menu commands still work after the newest document is closed', async ({ page }) => {
  await boot(page)
  const first = await openTextEdit(page)
  const second = await newDocument(page)
  await second.locator('.os-window-control.close').click()
  await expect(docs(page)).toHaveCount(1)

  await saveAs(page, first, 'Survivor')
})

test('text restored from storage is cleaned before it is shown', async ({ page }) => {
  // A session saved by an older version, or edited by hand: storage is not
  // trusted (see app/utils/sessionSnapshot.ts).
  await page.addInitScript((key) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    localStorage.setItem(key, JSON.stringify({
      windows: [{
        id: 1,
        title: 'Old',
        kind: 'app',
        appId: 'textedit',
        rect: { x: 100, y: 80, width: 500, height: 360 },
        zIndex: 1,
        displayState: 'normal',
        appState: { html: '<p>kept <b>bold</b></p><img src="x" onerror="window.pwned=1"><script>window.pwned=2</script>' },
      }],
      nextWindowId: 2,
    }))
  }, SESSION_KEY)
  await boot(page)

  const win = docs(page).first()
  await expect(win.locator('.editor')).toHaveText('kept bold')
  await expect(win.locator('.editor b')).toHaveText('bold')
  await expect(win.locator('.editor img, .editor script')).toHaveCount(0)
  expect(await page.evaluate(() => (window as { pwned?: number }).pwned)).toBeUndefined()
})

test('a document too large for storage is reported, and the rest is still saved', async ({ page }) => {
  await boot(page)
  const big = await openTextEdit(page)
  const small = await newDocument(page)
  await typeInto(small, 'small document')
  // Past any browser's storage quota for the site.
  await big.locator('.editor').evaluate((el) => {
    el.textContent = 'x'.repeat(12 * 1024 * 1024)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })

  const notice = page.locator('.notification', { hasText: 'Document not saved' })
  await expect(notice).toBeVisible()
  await expect(notice).toContainText('This document is too large to keep after a reload. Your other changes are saved.')

  await reload(page)
  await expect(docs(page)).toHaveCount(2)
  await expect(docs(page).locator('.editor')).toHaveText(['', 'small document'])
})
