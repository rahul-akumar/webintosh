import { test, expect } from '@playwright/test'
import { isIgnorableConsoleText } from './helpers/boot'

// Deliberately does NOT seed the "already booted" flag - this is the one
// spec that pays for the full boot sequence (asset preload + typed
// animation) so the others don't have to.
test('boots past the boot screen to the desktop with no console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !isIgnorableConsoleText(msg.text())) {
      errors.push(msg.text())
    }
  })
  page.on('pageerror', (err) => errors.push(err.message))

  await page.goto('/')
  await expect(page.locator('.boot-screen')).toBeVisible()

  // Click to skip the typed animation rather than waiting out the full
  // multi-second sequence in every CI run.
  await page.locator('.boot-screen').click()

  await expect(page.locator('.boot-screen')).toBeHidden({ timeout: 15_000 })
  await expect(page.locator('.menu-bar')).toBeVisible()
  await expect(page.locator('.os-dock')).toBeVisible()

  expect(errors).toEqual([])
})

test.describe('when an asset never finishes loading', () => {
  // page.route can't see requests the service worker makes itself.
  test.use({ serviceWorkers: 'block' })

  test.beforeEach(async ({ page }) => {
    // Never answered: the request neither loads nor fails, like a stalled
    // connection or a phone that won't preload video.
    await page.route('**/wallpapers/end-of-daylight.mp4', () => {})
  })

  test('the boot still finishes and shows the desktop', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('.boot-screen')).toBeVisible()
    await expect(page.locator('.boot-screen')).toBeHidden({ timeout: 12_000 })
    await expect(page.locator('.menu-bar')).toBeVisible()
  })

  // The stalled video also holds up the page's load event, so don't wait
  // for it: click while the boot text is still typing.
  test('clicking while it types goes straight to the desktop', async ({ page }) => {
    await page.goto('/', { waitUntil: 'commit' })
    await expect(page.locator('.skip-hint')).toHaveText('Click anywhere to skip')
    await page.locator('.boot-screen').click()
    await expect(page.locator('.boot-screen')).toBeHidden({ timeout: 2_000 })
    await expect(page.locator('.menu-bar')).toBeVisible()
  })

  test('clicking while it waits for assets goes straight to the desktop', async ({ page }) => {
    await page.goto('/', { waitUntil: 'commit' })
    await expect(page.locator('.skip-hint')).toHaveText('Starting desktop...')
    await page.locator('.boot-screen').click()
    await expect(page.locator('.boot-screen')).toBeHidden({ timeout: 2_000 })
    await expect(page.locator('.menu-bar')).toBeVisible()
  })
})
