import { test, expect, type Page, type Locator } from '@playwright/test'
import { seedBooted } from './helpers/boot'

// The size menu used to hold HTML's seven legacy sizes under point labels. It
// showed 12pt for a new document, 10pt once you typed, and "12pt" made text
// larger than the text already there. It now lists real sizes, and shows the
// size the text at the caret is drawn at.

test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

async function boot(page: Page) {
  await seedBooted(page)
  await page.goto('/')
  await expect(page.locator('.clock')).not.toHaveText('')
}

async function openTextEdit(page: Page): Promise<Locator> {
  await boot(page)
  await page.locator('.desktop-icon .icon-button[title="TextEdit"]').dblclick({ force: true })
  const editor = page.locator('.os-window .editor')
  await editor.click()
  return editor
}

const sizeMenu = (page: Page) => page.locator('.os-window .size-selector')

/** Picks a size as a user does: the menu takes the focus from the document first. */
async function chooseSize(page: Page, size: string) {
  await sizeMenu(page).focus()
  await sizeMenu(page).selectOption({ label: size })
}

/** What the size menu reads. */
const sizeShown = (page: Page) =>
  sizeMenu(page).evaluate((el: HTMLSelectElement) => el.selectedOptions[0]?.textContent?.trim() ?? '')

/** The size the given text is drawn at, as CSS reports it. */
const sizeOf = (editor: Locator, text: string) =>
  editor.evaluate((el, text) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.textContent?.includes(text)) return getComputedStyle(node.parentElement!).fontSize
    }
    return null
  }, text)

async function selectBack(page: Page, characters: number) {
  for (let i = 0; i < characters; i++) await page.keyboard.press('Shift+ArrowLeft')
}

async function menu(page: Page, section: string, item: string) {
  await page.locator('.menu-left').getByText(section, { exact: true }).click()
  await page.locator('.menu-dropdown').first().getByText(item, { exact: true }).click()
}

/** The OS's shortcut modifier: Ctrl on macOS, Alt elsewhere. */
async function osModifier(page: Page): Promise<string> {
  return (await page.evaluate(() => /mac/i.test(navigator.platform))) ? 'Control' : 'Alt'
}

test('the size menu shows the size of the text, typed or not, zoomed or not', async ({ page }) => {
  const editor = await openTextEdit(page)
  await expect.poll(() => sizeShown(page)).toBe('14')

  await page.keyboard.type('Hello')
  expect(await sizeOf(editor, 'Hello')).toBe('14px')
  await expect.poll(() => sizeShown(page)).toBe('14')

  // Zoom magnifies the page; the text is still size 14.
  await menu(page, 'View', 'Zoom In')
  await editor.click()
  await expect(editor).toHaveCSS('zoom', '1.1')
  await expect.poll(() => sizeShown(page)).toBe('14')
})

test('a size chosen for selected text changes that text, and the menu follows the caret', async ({ page }) => {
  const editor = await openTextEdit(page)
  await page.keyboard.type('small big')
  await selectBack(page, 3)

  await chooseSize(page, '24')
  expect(await sizeOf(editor, 'big')).toBe('24px')
  expect(await sizeOf(editor, 'small')).toBe('14px')
  await expect.poll(() => sizeShown(page)).toBe('24')
  // The selection survives, so the next size goes to the same text.
  expect(await page.evaluate(() => String(document.getSelection()))).toBe('big')

  // Text that already has a size takes a new one, 48 included: that is the
  // size the browser's own command writes.
  for (const size of ['36', '48', '24', '9']) {
    await chooseSize(page, size)
    expect(await sizeOf(editor, 'big')).toBe(`${size}px`)
    expect(await sizeOf(editor, 'small')).toBe('14px')
    await expect.poll(() => sizeShown(page)).toBe(size)
  }

  await page.keyboard.press('Home')
  await expect.poll(() => sizeShown(page)).toBe('14')
  await page.keyboard.press('End')
  await expect.poll(() => sizeShown(page)).toBe('9')

  // Sizes are written as styles: the legacy size attribute is gone.
  expect(await editor.innerHTML()).not.toContain('size=')
})

test('a size chosen with nothing selected goes to what is typed next', async ({ page }) => {
  const editor = await openTextEdit(page)
  await page.keyboard.type('small ')

  await chooseSize(page, '36')
  await expect.poll(() => sizeShown(page)).toBe('36')
  await page.keyboard.type('big')

  expect(await sizeOf(editor, 'big')).toBe('36px')
  expect(await sizeOf(editor, 'small')).toBe('14px')
  await expect.poll(() => sizeShown(page)).toBe('36')
  expect(await editor.innerHTML()).not.toContain('size=')
})

test('Larger and Smaller step through the sizes', async ({ page }) => {
  const editor = await openTextEdit(page)
  const mod = await osModifier(page)
  await page.keyboard.type('word')
  await selectBack(page, 4)

  await page.keyboard.press(`${mod}+=`)
  expect(await sizeOf(editor, 'word')).toBe('18px')
  await page.keyboard.press(`${mod}+=`)
  expect(await sizeOf(editor, 'word')).toBe('24px')
  await expect.poll(() => sizeShown(page)).toBe('24')

  for (let i = 0; i < 3; i++) await page.keyboard.press(`${mod}+-`)
  expect(await sizeOf(editor, 'word')).toBe('13px')
  await expect.poll(() => sizeShown(page)).toBe('13')
})

test('a chosen size comes back after a reload', async ({ page }) => {
  const editor = await openTextEdit(page)
  await page.keyboard.type('small big')
  await selectBack(page, 3)
  await chooseSize(page, '24')
  expect(await sizeOf(editor, 'big')).toBe('24px')

  await page.reload()
  await expect(page.locator('.clock')).not.toHaveText('')
  await expect(editor).toHaveText('small big')
  expect(await sizeOf(editor, 'big')).toBe('24px')
  expect(await sizeOf(editor, 'small')).toBe('14px')
})

test('text sized the old way shows the size it is drawn at', async ({ page }) => {
  const editor = await openTextEdit(page)
  await page.evaluate(async () => {
    const html = new Blob(['<font size="5">old</font>'], { type: 'text/html' })
    const text = new Blob(['old'], { type: 'text/plain' })
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': html, 'text/plain': text })])
  })
  await page.keyboard.press('ControlOrMeta+v')
  await expect(editor).toHaveText('old')

  // Legacy size 5 is 24 pixels.
  expect(await sizeOf(editor, 'old')).toBe('24px')
  await expect.poll(() => sizeShown(page)).toBe('24')
  expect(await editor.innerHTML()).not.toContain('size=')

  // 16 is not a size the menu lists; it is shown all the same.
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Backspace')
  await page.evaluate(async () => {
    const html = new Blob(['<span style="font-size: 16px">odd</span>'], { type: 'text/html' })
    const text = new Blob(['odd'], { type: 'text/plain' })
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': html, 'text/plain': text })])
  })
  await page.keyboard.press('ControlOrMeta+v')
  await expect(editor).toHaveText('odd')
  await expect.poll(() => sizeShown(page)).toBe('16')
})

test('one Undo takes a size change back, and Redo brings it again', async ({ page }) => {
  const editor = await openTextEdit(page)
  await page.keyboard.type('small big')
  await selectBack(page, 3)
  await chooseSize(page, '24')
  expect(await sizeOf(editor, 'big')).toBe('24px')

  await page.keyboard.press('ControlOrMeta+z')
  await expect(editor).toHaveText('small big')
  expect(await sizeOf(editor, 'big')).toBe('14px')
  await expect.poll(() => sizeShown(page)).toBe('14')

  await page.keyboard.press('ControlOrMeta+Shift+z')
  expect(await sizeOf(editor, 'big')).toBe('24px')
  expect(await sizeOf(editor, 'small')).toBe('14px')
  expect(await editor.innerHTML()).not.toContain('size=')
})

test('one size goes to a selection of mixed sizes and several paragraphs', async ({ page }) => {
  const editor = await openTextEdit(page)
  await page.keyboard.type('one two')
  await selectBack(page, 3)
  await chooseSize(page, '48')
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('three')
  expect(await sizeOf(editor, 'one')).toBe('14px')
  expect(await sizeOf(editor, 'two')).toBe('48px')

  await page.keyboard.press('ControlOrMeta+a')
  // The menu shows the size the selection starts with.
  await expect.poll(() => sizeShown(page)).toBe('14')
  await chooseSize(page, '18')
  for (const word of ['one', 'two', 'three']) expect(await sizeOf(editor, word)).toBe('18px')
  await expect.poll(() => sizeShown(page)).toBe('18')
})
