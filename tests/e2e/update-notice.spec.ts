import { test, expect, type Page } from '@playwright/test'
import { seedBooted } from './helpers/boot'

// A long-open tab learns about a deploy from version.json (written by each
// build, see vite.config.ts). Here a newer build is faked by answering that
// request with another id.

const VERSION_FILE = '**/version.json'
const FINDER_MODULE = /\/apps\/Finder\/index\.vue|\/assets\/Finder-[\w-]+\.js/

// The service worker would make these requests itself, out of page.route's
// reach (it lets version.json through to the network untouched).
test.use({ serviceWorkers: 'block' })

test.beforeEach(async ({ page }) => {
  await seedBooted(page)
  await page.goto('/')
  await expect(page.locator('.clock')).not.toHaveText('')
})

async function deployNewerBuild(page: Page) {
  await page.route(VERSION_FILE, (route) =>
    route.fulfill({ contentType: 'application/json', body: JSON.stringify({ build: 'newer-build' }) }),
  )
}

/** Marks this page load, so a reload shows as the mark being gone. */
async function markPageLoad(page: Page) {
  await page.evaluate(() => ((window as { loadMark?: boolean }).loadMark = true))
}
const stillSameLoad = (page: Page) => page.evaluate(() => !!(window as { loadMark?: boolean }).loadMark)

const notice = (page: Page) => page.locator('.notification', { hasText: 'Webintosh was updated' })

test('coming back online after a deploy shows a notice, and Reload loads the new build', async ({ page, context }) => {
  await markPageLoad(page)
  await deployNewerBuild(page)

  await context.setOffline(true)
  await context.setOffline(false)

  await expect(notice(page)).toBeVisible()
  await expect(notice(page)).toContainText('Reload to use the new version.')
  // It stays until acted on: it would be easy to miss otherwise.
  await page.waitForTimeout(6000)
  await expect(notice(page)).toBeVisible()
  expect(await stillSameLoad(page)).toBe(true)

  // The page now gets the build the server reports as live.
  await page.unroute(VERSION_FILE)
  await notice(page).getByRole('button', { name: 'Reload' }).click()
  await expect.poll(() => stillSameLoad(page).catch(() => true)).toBe(false)
  await expect(page.locator('.clock')).not.toHaveText('')
  await expect(notice(page)).toHaveCount(0)
})

test('no notice while the live build is the one running', async ({ page }) => {
  const checked = page.waitForResponse((res) => res.url().endsWith('/version.json'))
  // The tab coming back into view (headless tabs never change visibility).
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  expect(await (await checked).json()).toHaveProperty('build')

  await page.waitForTimeout(500)
  await expect(page.locator('.notification')).toHaveCount(0)
})

test('an app whose code is gone after a deploy offers Reload instead of Reopen', async ({ page }) => {
  await markPageLoad(page)
  await deployNewerBuild(page)
  // The old build's file for Finder no longer exists on the server.
  await page.route(FINDER_MODULE, (route) => route.fulfill({ status: 404, body: 'Not found' }))

  await page.locator('.desktop-icon', { hasText: 'Finder' }).first().dblclick()
  const crash = page.getByTestId('app-crash')
  await expect(crash).toContainText('Finder quit unexpectedly.')
  await expect(crash).toContainText('Webintosh was updated since this page loaded. Reload to open it.')
  await expect(crash.getByRole('button', { name: 'Reopen' })).toHaveCount(0)
  await expect(notice(page)).toBeVisible()

  await page.unroute(VERSION_FILE)
  await page.unroute(FINDER_MODULE)
  await crash.getByRole('button', { name: 'Reload' }).click()
  await expect.poll(() => stillSameLoad(page).catch(() => true)).toBe(false)

  // The reloaded page restores the Finder window, and now it loads.
  await expect(page.locator('.os-window', { hasText: 'FOLDERS' })).toBeVisible()
  await expect(page.getByTestId('app-crash')).toHaveCount(0)
})
