import { test, expect, type Page, type Locator } from '@playwright/test'
import { seedBooted } from './helpers/boot'

// With the system's "reduce motion" setting on, nothing should zoom, slide
// or tween its size: windows open, close, minimize and restore with a fade,
// and maximize and snap jump straight to their place. Each test records the
// computed style of the elements involved on every frame of the change.

type Frame = { transform: string; opacity: number; x: number; y: number; width: number; height: number }

// The service worker would answer version.json itself, out of page.route's
// reach (the notification test fakes a deploy through that file).
test.use({ serviceWorkers: 'block' })

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await seedBooted(page)
  await page.goto('/')
  await expect(page.locator('.clock')).not.toHaveText('')
})

/** Records every element matching selector on each frame until stopRecording. */
async function startRecording(page: Page, selector: string): Promise<void> {
  await page.evaluate((sel) => {
    const frames: Frame[] = []
    const w = window as unknown as { motionFrames: Frame[]; motionRecording: boolean }
    w.motionFrames = frames
    w.motionRecording = true
    const tick = () => {
      for (const el of Array.from(document.querySelectorAll(sel))) {
        const style = getComputedStyle(el)
        const r = el.getBoundingClientRect()
        frames.push({
          transform: style.transform,
          opacity: Number(style.opacity),
          x: Math.round(r.x),
          y: Math.round(r.y),
          width: Math.round(r.width),
          height: Math.round(r.height),
        })
      }
      if (w.motionRecording) requestAnimationFrame(tick)
    }
    tick()
  }, selector)
}

/** Lets the change play out for ms, then returns the frames recorded. */
async function stopRecording(page: Page, ms = 600): Promise<Frame[]> {
  return page.evaluate(async (wait) => {
    await new Promise((resolve) => setTimeout(resolve, wait))
    const w = window as unknown as { motionFrames: Frame[]; motionRecording: boolean }
    w.motionRecording = false
    return w.motionFrames
  }, ms)
}

const transforms = (frames: Frame[]) => [...new Set(frames.map((f) => f.transform))]
const sizes = (frames: Frame[]) => [...new Set(frames.map((f) => `${f.x},${f.y} ${f.width}x${f.height}`))]
const isFading = (frames: Frame[]) => frames.some((f) => f.opacity > 0 && f.opacity < 1)

async function openBlankWindow(page: Page): Promise<Locator> {
  await page.locator('.menu-left').getByText('File', { exact: true }).click()
  await page.locator('.menu-dropdown').first().getByText('Open Window', { exact: true }).click()
  const win = page.locator('.os-window').first()
  await expect(win).toBeVisible()
  await win.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))))
  return win
}

test('a window opens and closes with a fade, not a zoom', async ({ page }) => {
  await startRecording(page, '.os-window')
  const win = await openBlankWindow(page)
  let frames = await stopRecording(page)
  expect(frames.length).toBeGreaterThan(0)
  expect(transforms(frames)).toEqual(['none'])
  expect(isFading(frames)).toBe(true)

  await startRecording(page, '.os-window')
  await win.locator('.os-window-control.close').click()
  frames = await stopRecording(page)
  await expect(page.locator('.os-window')).toHaveCount(0)
  expect(transforms(frames)).toEqual(['none'])
  expect(isFading(frames)).toBe(true)
})

test('minimize and restore fade in place instead of flying to the Dock', async ({ page }) => {
  // TextEdit, since it has a Dock entry to restore it from.
  await page.locator('.desktop-icon .icon-button[title="TextEdit"]').dblclick({ force: true })
  const win = page.locator('.os-window').first()
  await expect(win).toBeVisible()
  await win.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))))
  const at = await win.boundingBox()

  await startRecording(page, '.os-window')
  await win.locator('.os-window-control.minimize').click()
  let frames = await stopRecording(page)
  await expect(page.locator('.os-window')).toHaveCount(0)
  expect(transforms(frames)).toEqual(['none'])
  expect(isFading(frames)).toBe(true)

  await startRecording(page, '.os-window')
  await page.locator('.dock-button[title="TextEdit"]').click()
  frames = await stopRecording(page)
  await expect(win).toBeVisible()
  expect(transforms(frames)).toEqual(['none'])
  expect(isFading(frames)).toBe(true)
  expect(await win.boundingBox()).toEqual(at)
})

test('maximize and unmaximize jump straight to the new size', async ({ page }) => {
  const win = await openBlankWindow(page)

  await startRecording(page, '.os-window')
  await win.locator('.os-window-control.maximize').click()
  let frames = await stopRecording(page)
  expect(sizes(frames)).toEqual(['60,60 360x220', '8,40 1264x672'])

  await startRecording(page, '.os-window')
  await win.locator('.os-window-control.maximize').click()
  frames = await stopRecording(page)
  expect(sizes(frames)).toEqual(['8,40 1264x672', '60,60 360x220'])
})

test('a window dropped on the left edge jumps into the left half', async ({ page }) => {
  const win = await openBlankWindow(page)
  const header = await win.locator('.os-window-header').boundingBox()
  await page.mouse.move(Math.round(header!.x + header!.width / 2), Math.round(header!.y + header!.height / 2))
  await page.mouse.down()
  await page.mouse.move(2, 300, { steps: 10 })
  await expect(page.locator('.snap-preview')).toBeVisible()

  const dragged = await win.boundingBox()
  await startRecording(page, '.os-window')
  await page.mouse.up()
  const frames = await stopRecording(page)
  const from = `${Math.round(dragged!.x)},${Math.round(dragged!.y)} ${Math.round(dragged!.width)}x${Math.round(dragged!.height)}`
  expect(sizes(frames)).toEqual([from, '8,40 632x672'])
})

test('Dock icons stay put when hovered and clicked', async ({ page }) => {
  // The Dock lists minimized windows only.
  await page.locator('.desktop-icon .icon-button[title="TextEdit"]').dblclick({ force: true })
  await page.locator('.os-window-control.minimize').click()
  await expect(page.locator('.os-window')).toHaveCount(0)
  const button = page.locator('.dock-button[title="TextEdit"]')
  await expect(button).toBeVisible()
  await startRecording(page, '.dock-button')
  await button.hover()
  await page.waitForTimeout(200)
  await page.mouse.down()
  await page.waitForTimeout(150)
  await page.mouse.up()
  const frames = await stopRecording(page, 300)
  expect(transforms(frames)).toEqual(['none'])
})

test('a notification fades in without sliding', async ({ page, context }) => {
  await page.route('**/version.json', (route) =>
    route.fulfill({ contentType: 'application/json', body: JSON.stringify({ build: 'newer-build' }) }),
  )
  await startRecording(page, '.notification')
  await context.setOffline(true)
  await context.setOffline(false)
  const notification = page.locator('.notification')
  await expect(notification).toBeVisible()
  await notification.hover()
  const frames = await stopRecording(page)
  expect(frames.length).toBeGreaterThan(0)
  expect(transforms(frames)).toEqual(['none'])
  expect(isFading(frames)).toBe(true)
})

test('with motion allowed, maximize still animates', async ({ page }) => {
  // The control for the frame recorder: it does see the in-between sizes.
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const win = await openBlankWindow(page)
  await startRecording(page, '.os-window')
  await win.locator('.os-window-control.maximize').click()
  const frames = await stopRecording(page)
  expect(sizes(frames).length).toBeGreaterThan(3)
})
