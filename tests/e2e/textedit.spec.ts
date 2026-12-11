import { test, expect, type Page, type Locator } from '@playwright/test'
import { seedBooted } from './helpers/boot'

test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

async function openTextEdit(page: Page): Promise<Locator> {
  await seedBooted(page)
  await page.goto('/')
  await expect(page.locator('.clock')).not.toHaveText('')
  await page.locator('.desktop-icon .icon-button[title="TextEdit"]').dblclick({ force: true })
  const editor = page.locator('.os-window .editor')
  await editor.click()
  return editor
}

/** Puts data on the real clipboard, then pastes it with the keyboard. */
async function pasteFromClipboard(page: Page, data: Record<string, string>) {
  await page.evaluate(async (data) => {
    const item: Record<string, Blob> = {}
    for (const [type, value] of Object.entries(data)) item[type] = new Blob([value], { type })
    await navigator.clipboard.write([new ClipboardItem(item)])
  }, data)
  await page.keyboard.press('ControlOrMeta+v')
}

const pwned = (page: Page) => page.evaluate(() => (window as { pwned?: number }).pwned)

test('pasted rich text keeps its formatting but nothing in it runs', async ({ page }) => {
  const editor = await openTextEdit(page)
  await pasteFromClipboard(page, {
    'text/html':
      '<b>bold</b> <i>italic</i> <a href="javascript:window.pwned=2">link</a>' +
      '<img src="https://invalid.test/x.png" onerror="window.pwned=1">' +
      '<svg><image href="x" onerror="window.pwned=3"></image></svg>' +
      '<style>.os-root { display: none }</style>',
    'text/plain': 'bold italic link',
  })

  await expect(editor.locator('b')).toHaveText('bold')
  await expect(editor.locator('i')).toHaveText('italic')
  await expect(editor.locator('a')).toHaveText('link')
  await expect(editor.locator('a')).not.toHaveAttribute('href', /.*/)
  await expect(editor.locator('[onerror], svg, style')).toHaveCount(0)
  // Give a failed image load time to fire its handler, were it still there.
  await page.waitForTimeout(500)
  expect(await pwned(page)).toBeUndefined()
  await editor.locator('a').click()
  expect(await pwned(page)).toBeUndefined()
  await expect(page.locator('.os-root')).toBeVisible()
})

test('pasted plain text stays text, line breaks included', async ({ page }) => {
  const editor = await openTextEdit(page)
  const code = 'if (a <b> c) {\n  run("<img src=x onerror=window.pwned=1>")\n}'
  await pasteFromClipboard(page, { 'text/plain': code })

  await expect(editor).toHaveText(/if \(a <b> c\)/)
  expect((await editor.innerText()).replace(/\u00a0/g, ' ')).toBe(code)
  await expect(editor.locator('b, img')).toHaveCount(0)
  await page.waitForTimeout(500)
  expect(await pwned(page)).toBeUndefined()
})

/** Fires a drop at the point between `offset` and the next character of the editor's text. */
async function dropAt(editor: Locator, offset: number, html: string, plain: string): Promise<boolean> {
  return editor.evaluate(
    (el, { offset, html, plain }) => {
      const range = document.createRange()
      range.setStart(el.firstChild!, offset)
      const r = range.getBoundingClientRect()
      const dt = new DataTransfer()
      dt.setData('text/html', html)
      dt.setData('text/plain', plain)
      const drop = new DragEvent('drop', {
        dataTransfer: dt,
        bubbles: true,
        cancelable: true,
        clientX: r.left + 1,
        clientY: r.top + r.height / 2,
      })
      el.dispatchEvent(drop)
      return drop.defaultPrevented
    },
    { offset, html, plain },
  )
}

test('text dragged in from outside is cleaned and lands where it is dropped', async ({ page }) => {
  const editor = await openTextEdit(page)
  await page.keyboard.type('start end')

  // Between "start " and "end".
  await dropAt(
    editor,
    6,
    '<i>dropped</i><img src="https://invalid.test/y.png" onerror="window.pwned=1"><b>!</b>',
    'dropped!',
  )

  await expect(editor.locator('i')).toHaveText('dropped')
  expect((await editor.textContent())?.replace(/\u00a0/g, ' ')).toBe('start dropped!end')
  await expect(editor.locator('img')).toHaveAttribute('src', 'https://invalid.test/y.png')
  await expect(editor.locator('[onerror]')).toHaveCount(0)
  await page.waitForTimeout(500)
  expect(await pwned(page)).toBeUndefined()
})

// Playwright cannot drive a native drag of selected text, so this checks the
// hand-off: a drag that starts in the document is left to the browser, which
// moves the text itself, and a drop from outside afterwards is cleaned again.
test('a drag that starts in the document is left to the browser', async ({ page }) => {
  const editor = await openTextEdit(page)
  await page.keyboard.type('alpha beta')

  await editor.dispatchEvent('dragstart')
  expect(await dropAt(editor, 5, '<i>moved</i>', 'moved')).toBe(false)
  await expect(editor.locator('i')).toHaveCount(0)

  await editor.dispatchEvent('dragend')
  expect(await dropAt(editor, 5, '<i>outside</i>', 'outside')).toBe(true)
  await expect(editor.locator('i')).toHaveText('outside')
})

// The document's content never carries the component's scope attribute, and
// the Tailwind base reset strips list markers, so lists used to show as plain
// lines of text.
test('lists made with the toolbar show their bullets and numbers', async ({ page }) => {
  const editor = await openTextEdit(page)
  await page.locator('.os-window button[title="Bullet List"]').click()
  await page.keyboard.type('first')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.locator('.os-window button[title="Numbered List"]').click()
  await page.keyboard.type('one')

  const marker = (selector: string) =>
    editor.locator(selector).evaluate((el) => getComputedStyle(el).listStyleType)
  expect(await marker('ul')).toBe('disc')
  expect(await marker('ol')).toBe('decimal')
  const indent = await editor.locator('li').first().evaluate((li) => li.getBoundingClientRect().left)
  const edge = await editor.evaluate((el) => el.getBoundingClientRect().left)
  expect(indent - edge).toBeGreaterThan(30)
})
