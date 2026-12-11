import { test, expect, type Page, type Locator, type BrowserContext } from '@playwright/test'
import { seedBooted } from './helpers/boot'

// Saved documents, as on a Mac: TextEdit saves them into Documents, Finder
// shows them there and in the Trash, and both open them.

async function boot(page: Page) {
  await seedBooted(page)
  await page.goto('/')
  await expect(page.locator('.clock')).not.toHaveText('')
}

async function reload(page: Page) {
  await page.reload()
  await expect(page.locator('.clock')).not.toHaveText('')
}

const textEditWindows = (page: Page) => page.locator('.os-window', { has: page.locator('.editor') })
const finderWindows = (page: Page) => page.locator('.os-window', { has: page.locator('.finder-app') })
const titled = (page: Page, title: string) =>
  page.locator('.os-window', { has: page.locator('.os-window-title', { hasText: new RegExp(`^${title}$`) }) })

/** The window last opened, pinned by id: the DOM order follows the stacking order. */
async function pin(windows: Locator): Promise<Locator> {
  const id = await windows.last().getAttribute('data-window-id')
  return windows.page().locator(`.os-window[data-window-id="${id}"]`)
}

async function newTextEdit(page: Page): Promise<Locator> {
  const before = await textEditWindows(page).count()
  if (before === 0) {
    await page.locator('.desktop-icon .icon-button[title="TextEdit"]').dblclick({ force: true })
  } else {
    await menu(page, 'File', 'New')
  }
  await expect(textEditWindows(page)).toHaveCount(before + 1)
  return pin(textEditWindows(page))
}

/** Close a window, and wait for it to finish going (it fades out). */
async function close(win: Locator) {
  await win.locator('.os-window-control.close').click()
  await expect(win).toHaveCount(0)
}

async function openFinder(page: Page): Promise<Locator> {
  await page.locator('.desktop-icon .icon-button[title="Finder"]').dblclick({ force: true })
  await expect(finderWindows(page)).toHaveCount(1)
  return pin(finderWindows(page))
}

async function menu(page: Page, section: string, item: string) {
  await page.locator('.menu-left').getByText(section, { exact: true }).click()
  await page.locator('.menu-dropdown').first().getByText(item, { exact: true }).click()
}

async function contextMenu(page: Page, target: Locator, item: string) {
  await target.click({ button: 'right' })
  await page.locator('.menu-dropdown').first().getByText(item, { exact: true }).click()
}

/** Drags a window off the ones under it, so they can be clicked. */
async function moveAside(win: Locator) {
  const header = await win.locator('.os-window-header').boundingBox()
  const page = win.page()
  // The middle of the title bar: its left end holds the window controls.
  const x = header!.x + header!.width / 2
  const y = header!.y + header!.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 600, y + 250, { steps: 5 })
  await page.mouse.up()
}

const sheet = (win: Locator) => win.locator('.os-sheet')
const button = (win: Locator, name: string) => sheet(win).getByRole('button', { name, exact: true })

async function type(win: Locator, text: string) {
  await win.locator('.editor').click()
  await win.page().keyboard.type(text)
}

/** Save the window's document under name, from File > Save. */
async function save(page: Page, win: Locator, name: string) {
  await win.locator('.editor').click()
  await menu(page, 'File', 'Save')
  await sheet(win).locator('input').fill(name)
  await sheet(win).locator('input').press('Enter')
  await expect(sheet(win)).toHaveCount(0)
  await expect(win.locator('.os-window-title')).toHaveText(name)
}

async function showFolder(finder: Locator, name: 'Documents' | 'Trash') {
  await finder.locator('.sidebar-item', { hasText: name }).click()
}

const fileNames = (finder: Locator) => finder.locator('.file-item .file-name')
const file = (finder: Locator, name: string) => finder.locator(`.file-item[data-file="${name}"]`)

/** Lets a saved document's automatic save run (it waits for typing to pause). */
const settle = (page: Page) => page.waitForTimeout(700)

test('a saved document is in Finder, and opens from there with its text', async ({ page }) => {
  await boot(page)
  const doc = await newTextEdit(page)
  await type(doc, 'Dear diary')
  await save(page, doc, 'Diary')
  await close(doc)

  const finder = await openFinder(page)
  await expect(finder.locator('.toolbar-title')).toHaveText('Documents')
  await expect(fileNames(finder)).toHaveText(['Diary'])
  await file(finder, 'Diary').dblclick()
  const reopened = titled(page, 'Diary')
  await expect(reopened.locator('.editor')).toHaveText('Dear diary')

  // Opening it again brings that window forward instead of a second copy.
  await finder.locator('.os-window-header').click()
  await file(finder, 'Diary').dblclick()
  await expect(titled(page, 'Diary')).toHaveCount(1)
  await expect(reopened).toHaveClass(/\bactive\b/)
})

test('changes to a saved document are saved as you type, and survive a reload', async ({ page }) => {
  await boot(page)
  const doc = await newTextEdit(page)
  await type(doc, 'first draft')
  await save(page, doc, 'Essay')
  await page.keyboard.type(', revised')
  await settle(page)

  await reload(page)
  await expect(titled(page, 'Essay').locator('.editor')).toHaveText('first draft, revised')

  // Closing straight after typing keeps the last edit too.
  await type(titled(page, 'Essay'), '!')
  await close(titled(page, 'Essay'))
  const finder = await openFinder(page)
  await file(finder, 'Essay').dblclick()
  await expect(titled(page, 'Essay').locator('.editor')).toHaveText('first draft, revised!')
})

test('Save on a saved document saves it without asking for a name', async ({ page }) => {
  await boot(page)
  const doc = await newTextEdit(page)
  await type(doc, 'v1')
  await save(page, doc, 'Draft')
  await page.keyboard.type(' v2')
  await menu(page, 'File', 'Save')
  await expect(sheet(doc)).toHaveCount(0)

  await close(doc)
  const finder = await openFinder(page)
  await file(finder, 'Draft').dblclick()
  await expect(titled(page, 'Draft').locator('.editor')).toHaveText('v1 v2')
})

test('Open lists documents, newest first, and opens one in an empty untitled window', async ({ page }) => {
  await boot(page)
  const a = await newTextEdit(page)
  await type(a, 'alpha')
  await save(page, a, 'Alpha')
  const b = await newTextEdit(page)
  await type(b, 'beta')
  await save(page, b, 'Beta')
  await close(a)
  await close(b)

  const blank = await newTextEdit(page)
  await blank.locator('.editor').click()
  await menu(page, 'File', 'Open…')
  await expect(sheet(blank).locator('.open-item-name')).toHaveText(['Beta', 'Alpha'])
  await sheet(blank).getByText('Alpha').dblclick()

  // The empty window became the document.
  await expect(textEditWindows(page)).toHaveCount(1)
  await expect(blank.locator('.os-window-title')).toHaveText('Alpha')
  await expect(blank.locator('.editor')).toHaveText('alpha')

  // From a window with text in it, Open uses a new window.
  await menu(page, 'File', 'Open…')
  await sheet(blank).getByText('Beta').click()
  await button(blank, 'Open').click()
  await expect(textEditWindows(page)).toHaveCount(2)
  await expect(titled(page, 'Beta').locator('.editor')).toHaveText('beta')
  await expect(blank.locator('.editor')).toHaveText('alpha')
})

test('Open with no documents says so', async ({ page }) => {
  await boot(page)
  const doc = await newTextEdit(page)
  await doc.locator('.editor').click()
  await menu(page, 'File', 'Open…')
  await expect(sheet(doc)).toContainText('No documents yet.')
  await expect(button(doc, 'Open')).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(sheet(doc)).toHaveCount(0)
})

test('saving under a taken name asks before replacing that document', async ({ page }) => {
  await boot(page)
  const first = await newTextEdit(page)
  await type(first, 'old text')
  await save(page, first, 'Notes')
  await close(first)

  const second = await newTextEdit(page)
  await type(second, 'new text')
  await menu(page, 'File', 'Save')
  await sheet(second).locator('input').fill('notes') // Names match whatever their case.
  await button(second, 'Save').click()
  await expect(sheet(second)).toContainText('“Notes” already exists. Do you want to replace it?')

  // Cancel goes back to naming it.
  await button(second, 'Cancel').click()
  await expect(sheet(second).locator('input')).toHaveValue('notes')
  await button(second, 'Save').click()
  await button(second, 'Replace').click()
  await expect(sheet(second)).toHaveCount(0)
  await expect(second.locator('.os-window-title')).toHaveText('Notes')

  const finder = await openFinder(page)
  await expect(fileNames(finder)).toHaveText(['Notes'])
  await close(second)
  await file(finder, 'Notes').dblclick()
  await expect(titled(page, 'Notes').locator('.editor')).toHaveText('new text')
})

test('a document open in another window cannot be replaced', async ({ page }) => {
  await boot(page)
  const first = await newTextEdit(page)
  await type(first, 'keep me')
  await save(page, first, 'Busy')
  const second = await newTextEdit(page)
  await type(second, 'other')
  await menu(page, 'File', 'Save')
  await sheet(second).locator('input').fill('Busy')
  await button(second, 'Save').click()
  await expect(sheet(second)).toContainText('“Busy” is open in another window.')
  await button(second, 'OK').click()
  await expect(sheet(second).locator('input')).toBeVisible()
})

test('Finder moves a document to the Trash, puts it back, and deletes it after asking', async ({ page }) => {
  await boot(page)
  const doc = await newTextEdit(page)
  await type(doc, 'temporary')
  await save(page, doc, 'Scratch')
  await close(doc)

  const finder = await openFinder(page)
  await contextMenu(page, file(finder, 'Scratch'), 'Move to Trash')
  await expect(fileNames(finder)).toHaveCount(0)
  await expect(finder.locator('.finder-empty')).toHaveText('Documents you save in TextEdit appear here.')

  await showFolder(finder, 'Trash')
  await expect(fileNames(finder)).toHaveText(['Scratch'])
  await expect(finder.locator('.finder-bar')).toContainText('1 item')
  await contextMenu(page, file(finder, 'Scratch'), 'Put Back')
  await expect(finder.locator('.finder-empty')).toHaveText('The Trash is empty.')
  await showFolder(finder, 'Documents')
  await expect(fileNames(finder)).toHaveText(['Scratch'])

  // Back to the Trash, and delete it for good; Cancel first leaves it.
  await contextMenu(page, file(finder, 'Scratch'), 'Move to Trash')
  await showFolder(finder, 'Trash')
  await contextMenu(page, file(finder, 'Scratch'), 'Delete Immediately…')
  await expect(sheet(finder)).toContainText('Delete “Scratch” permanently?')
  await button(finder, 'Cancel').click()
  await expect(fileNames(finder)).toHaveText(['Scratch'])
  await contextMenu(page, file(finder, 'Scratch'), 'Delete Immediately…')
  await button(finder, 'Delete').click()
  await expect(fileNames(finder)).toHaveCount(0)

  await reload(page)
  const after = await pin(finderWindows(page))
  await showFolder(after, 'Trash')
  await expect(fileNames(after)).toHaveCount(0)
  await showFolder(after, 'Documents')
  await expect(fileNames(after)).toHaveCount(0)
})

test('Empty Trash asks, then erases everything in the Trash', async ({ page }) => {
  await boot(page)
  for (const name of ['One', 'Two']) {
    const doc = await newTextEdit(page)
    await type(doc, name)
    await save(page, doc, name)
    await close(doc)
  }
  const finder = await openFinder(page)
  const mod = await osModifier(page)
  await finder.locator('.finder-files').click({ position: { x: 5, y: 5 } })
  for (const name of ['One', 'Two']) {
    await file(finder, name).click()
    await page.keyboard.press(`${mod}+Backspace`)
  }
  await expect(fileNames(finder)).toHaveCount(0)

  await showFolder(finder, 'Trash')
  await expect(finder.locator('.finder-bar')).toContainText('2 items')
  await finder.locator('.finder-bar').getByRole('button', { name: 'Empty' }).click()
  await expect(sheet(finder)).toContainText('permanently erase the items in the Trash')
  await button(finder, 'Empty Trash').click()
  await expect(fileNames(finder)).toHaveCount(0)
  await expect(finder.locator('.finder-bar').getByRole('button', { name: 'Empty' })).toBeDisabled()
})

test('a document put back where its name is taken gets a free name', async ({ page }) => {
  await boot(page)
  const doc = await newTextEdit(page)
  await type(doc, 'original')
  await save(page, doc, 'Plan')
  await close(doc)
  const finder = await openFinder(page)
  await contextMenu(page, file(finder, 'Plan'), 'Move to Trash')

  const again = await newTextEdit(page)
  await type(again, 'newer')
  await save(page, again, 'Plan')

  await finder.locator('.os-window-header').click()
  await showFolder(finder, 'Trash')
  await contextMenu(page, file(finder, 'Plan'), 'Put Back')
  await showFolder(finder, 'Documents')
  await expect(fileNames(finder)).toHaveText(['Plan', 'Plan 2'])
})

test('a document deleted while open keeps its text, and Save asks for a name again', async ({ page }) => {
  await boot(page)
  const doc = await newTextEdit(page)
  await type(doc, 'still here')
  await save(page, doc, 'Doomed')
  const finder = await openFinder(page)
  await moveAside(finder)
  await contextMenu(page, file(finder, 'Doomed'), 'Move to Trash')
  await showFolder(finder, 'Trash')
  await contextMenu(page, file(finder, 'Doomed'), 'Delete Immediately…')
  await button(finder, 'Delete').click()
  await expect(fileNames(finder)).toHaveCount(0)

  await type(doc, ' and more')
  await settle(page)
  await expect(doc.locator('.editor')).toHaveText('still here and more')
  await menu(page, 'File', 'Save')
  await expect(sheet(doc).locator('input')).toHaveValue('Doomed')
  await sheet(doc).locator('input').press('Enter')
  await expect(sheet(doc)).toHaveCount(0)
  await showFolder(finder, 'Documents')
  await expect(fileNames(finder)).toHaveText(['Doomed'])
})

test('a document saved in one tab shows in Finder in another', async ({ context }) => {
  const openTab = async (ctx: BrowserContext) => {
    const page = await ctx.newPage()
    await boot(page)
    return page
  }
  const a = await openTab(context)
  const b = await openTab(context)
  const finder = await openFinder(b)

  const doc = await newTextEdit(a)
  await type(doc, 'shared')
  await save(a, doc, 'Shared')
  await expect(fileNames(finder)).toHaveText(['Shared'])
})

// --- Keyboard shortcuts and closing unsaved documents ---

/** The OS's shortcut modifier: Ctrl on macOS, Alt elsewhere. */
async function osModifier(page: Page) {
  return (await page.evaluate(() => /mac/i.test(navigator.platform))) ? 'Control' : 'Alt'
}

const menuItem = (page: Page, section: string, item: string) =>
  page.locator('.menu-left').getByText(section, { exact: true }).click()
    .then(() => page.locator('.menu-dropdown').first().locator('.menu-item', { has: page.getByText(item, { exact: true }) }))

test('the File menu shortcuts save and open documents', async ({ page }) => {
  await boot(page)
  const mod = await osModifier(page)
  const doc = await newTextEdit(page)
  await type(doc, 'One')

  // Save, the first time, asks for a name.
  await page.keyboard.press(`${mod}+s`)
  await expect(sheet(doc).locator('input')).toBeFocused()
  await page.keyboard.type('Keys')
  await page.keyboard.press('Enter')
  await expect(sheet(doc)).toHaveCount(0)
  await expect(doc.locator('.os-window-title')).toHaveText('Keys')

  // Then it just saves.
  await page.keyboard.type(' two')
  await page.keyboard.press(`${mod}+s`)
  await page.waitForTimeout(200)
  await expect(sheet(doc)).toHaveCount(0)

  // Save As asks for a new name, offering the current one.
  await page.keyboard.press(`${mod}+Shift+s`)
  await expect(sheet(doc).locator('input')).toHaveValue('Keys')
  await page.keyboard.press('Escape')
  await expect(sheet(doc)).toHaveCount(0)

  // Open lists the documents.
  await page.keyboard.press(`${mod}+o`)
  await expect(sheet(doc).getByRole('option')).toHaveCount(1)
  await expect(sheet(doc).getByRole('option')).toContainText('Keys')
  await page.keyboard.press('Escape')
  await expect(sheet(doc)).toHaveCount(0)

  // None of the shortcuts typed into the document, and typing carries on
  // where it was.
  await page.keyboard.type('!')
  await expect(doc.locator('.editor')).toHaveText('One two!')
})

test('menus show the shortcuts that work, and grey out what does nothing', async ({ page }) => {
  await boot(page)
  const isMac = (await osModifier(page)) === 'Control'
  await newTextEdit(page)

  const save = await menuItem(page, 'File', 'Save')
  await expect(save.locator('.accel')).toHaveText(isMac ? '⌃S' : 'Alt+S')
  await expect(save).toHaveAttribute('aria-disabled', 'false')
  await page.keyboard.press('Escape')

  // Copy and Undo are the browser's own keys.
  const copy = await menuItem(page, 'Edit', 'Copy')
  await expect(copy.locator('.accel')).toHaveText(isMac ? '⌘C' : 'Ctrl+C')
  await page.keyboard.press('Escape')

  // Find isn't built yet.
  const find = await menuItem(page, 'Edit', 'Find…')
  await expect(find).toHaveAttribute('aria-disabled', 'true')
  await expect(find).toHaveClass(/disabled/)
})

test('a sheet keeps the menu shortcuts from acting on the document behind it', async ({ page }) => {
  await boot(page)
  const mod = await osModifier(page)
  const doc = await newTextEdit(page)
  await type(doc, 'plain')
  await page.keyboard.press(`${mod}+s`)
  await expect(sheet(doc).locator('input')).toBeFocused()

  // Bold, typed in the name field, must not bold the document.
  await page.keyboard.press(`${mod}+b`)
  await page.keyboard.press('Escape')
  await expect(sheet(doc)).toHaveCount(0)
  await page.keyboard.type(' text')
  await expect(doc.locator('.editor')).toHaveText('plain text')
  expect(await doc.locator('.editor').evaluate((el) => el.querySelector('b, strong') === null)).toBe(true)
})

test('closing a document that was never saved asks first', async ({ page }) => {
  await boot(page)
  const mod = await osModifier(page)
  const doc = await newTextEdit(page)
  await type(doc, 'Draft')

  await doc.locator('.os-window-control.close').click()
  await expect(sheet(doc).locator('.os-sheet-title')).toHaveText('Do you want to save the changes made to the document “Untitled”?')
  await expect(button(doc, 'Save…')).toBeFocused()

  // Cancel keeps the window and its text, and typing carries on.
  await button(doc, 'Cancel').click()
  await expect(sheet(doc)).toHaveCount(0)
  await page.keyboard.type(' one')
  await expect(doc.locator('.editor')).toHaveText('Draft one')

  // Closing from the keyboard asks too; Escape cancels.
  await page.keyboard.press(`${mod}+w`)
  await expect(sheet(doc).locator('.os-sheet-title')).toContainText('Do you want to save')
  await page.keyboard.press('Escape')
  await expect(sheet(doc)).toHaveCount(0)
  await expect(doc).toHaveCount(1)

  // Don't Save closes it, and nothing is saved.
  await doc.locator('.os-window-control.close').click()
  await button(doc, 'Don’t Save').click()
  await expect(textEditWindows(page)).toHaveCount(0)
  const finder = await openFinder(page)
  await expect(finder.locator('.finder-empty')).toBeVisible()
  await expect(fileNames(finder)).toHaveCount(0)
})

test('Save while closing names the document, saves it, then closes the window', async ({ page }) => {
  await boot(page)
  const doc = await newTextEdit(page)
  await type(doc, 'Keep me')

  // Cancelling the name keeps the window open.
  await doc.locator('.os-window-control.close').click()
  await button(doc, 'Save…').click()
  await expect(sheet(doc).locator('input')).toBeFocused()
  await button(doc, 'Cancel').click()
  await expect(sheet(doc)).toHaveCount(0)
  await expect(doc).toHaveCount(1)

  await doc.locator('.os-window-control.close').click()
  await button(doc, 'Save…').click()
  await sheet(doc).locator('input').fill('Kept')
  await sheet(doc).locator('input').press('Enter')
  await expect(textEditWindows(page)).toHaveCount(0)

  const finder = await openFinder(page)
  await expect(fileNames(finder)).toHaveText(['Kept'])
  await file(finder, 'Kept').dblclick()
  await expect(titled(page, 'Kept').locator('.editor')).toHaveText('Keep me')
})

test('an empty document, or a saved one, closes without asking', async ({ page }) => {
  await boot(page)
  const empty = await newTextEdit(page)
  await close(empty)

  const doc = await newTextEdit(page)
  await type(doc, 'Saved text')
  await save(page, doc, 'Saved')
  await type(doc, ' and edited')
  await close(doc)
  const finder = await openFinder(page)
  await file(finder, 'Saved').dblclick()
  await expect(titled(page, 'Saved').locator('.editor')).toHaveText('Saved text and edited')
})

test("Finder's Go menu and its shortcuts open its folders", async ({ page }) => {
  await boot(page)
  const mod = await osModifier(page)
  const finder = await openFinder(page)
  await expect(finder.locator('.toolbar-title')).toHaveText('Documents')

  await page.keyboard.press(`${mod}+Shift+a`)
  await expect(finder.locator('.toolbar-title')).toHaveText('Applications')
  await menu(page, 'Go', 'Music')
  await expect(finder.locator('.toolbar-title')).toHaveText('Music')
  await page.keyboard.press(`${mod}+Shift+o`)
  await expect(finder.locator('.toolbar-title')).toHaveText('Documents')
})
