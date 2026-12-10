import { test, expect, type Page } from '@playwright/test'
import { seedBooted } from './helpers/boot'

// Each window isolates its app: an app whose code fails to load, or that
// throws, shows a "quit unexpectedly" screen in its own window while the
// rest of the OS keeps working.

// Finder's component module (dev: the .vue file; build: its hashed chunk).
const FINDER_MODULE = /\/apps\/Finder\/index\.vue|\/assets\/Finder-[\w-]+\.js/

// The service worker would fetch the module itself, out of page.route's
// reach, so the faked failures below would never happen.
test.use({ serviceWorkers: 'block' })

test.beforeEach(async ({ page }) => {
  await seedBooted(page)
  await page.goto('/')
  await expect(page.locator('.clock')).not.toHaveText('')
})

function windowTitled(page: Page, title: string) {
  return page.locator('.os-window', { has: page.locator('.os-window-title', { hasText: title }) })
}

async function openFromDesktop(page: Page, label: string) {
  await page.locator('.desktop-icon', { hasText: label }).first().dblclick()
}

test('an app that fails to load shows a crash screen, and Reopen retries the load', async ({ page }) => {
  await page.route(FINDER_MODULE, (route) => route.abort())

  await openFromDesktop(page, 'Finder')
  const finder = windowTitled(page, 'Finder')
  const crash = finder.getByTestId('app-crash')
  await expect(crash).toBeVisible()
  await expect(crash).toContainText('Finder quit unexpectedly.')
  await expect(crash).toContainText("couldn't be loaded")

  // Connection is back: Reopen loads the real app in the same window.
  await page.unroute(FINDER_MODULE)
  await crash.getByRole('button', { name: 'Reopen' }).click()
  await expect(crash).toHaveCount(0)
  await expect(finder.getByText('FOLDERS')).toBeVisible()
})

test('an app that throws is contained to its window; the rest of the OS keeps working', async ({ page }) => {
  await page.route(FINDER_MODULE, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: "export default { name: 'Finder', setup() { throw new Error('Finder exploded') } }",
    }),
  )

  await openFromDesktop(page, 'TextEdit')
  const textEdit = windowTitled(page, 'Untitled')
  await expect(textEdit.locator('.editor')).toBeVisible()

  await openFromDesktop(page, 'Finder')
  const finder = windowTitled(page, 'Finder')
  const crash = finder.getByTestId('app-crash')
  await expect(crash).toContainText('Finder quit unexpectedly.')
  await expect(crash).toContainText('Finder exploded')

  // Close removes only the crashed window.
  await crash.getByRole('button', { name: 'Close' }).click()
  await expect(finder).toHaveCount(0)

  // The other app is untouched and still usable.
  await textEdit.locator('.editor').click()
  await page.keyboard.type('still here')
  await expect(textEdit.locator('.editor')).toHaveText('still here')
})
