import { test, expect } from '@playwright/test'
import { seedBooted } from './helpers/boot'

// Each theme swatch in Settings is drawn from the tokens of the theme it
// offers: it carries that theme's id in data-theme. That only works if a theme
// id on an element gives its subtree the whole theme, defaults included - a
// knob the offered theme leaves alone must not leak in from the active theme.

for (const active of ['retro-95', 'glassmorphic-light', 'oldschool-dark']) {
  test(`theme swatches show their own theme while ${active} is active`, async ({ page }) => {
    await seedBooted(page)
    await page.goto('/')
    await expect(page.locator('.clock')).not.toHaveText('')
    await page.locator('.desktop-icon', { hasText: 'System Settings' }).first().dblclick()
    const settings = page.locator('.os-window').first()
    await settings.locator('.nav-item', { hasText: 'Appearance' }).click()
    await settings.locator(`.theme-option:has(.theme-preview.${active})`).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', active)

    const glass = settings.locator('.theme-preview.glassmorphic-light')
    const retro = settings.locator('.theme-preview.retro-95')

    // Glass: a translucent window with a flat 1px border and no bevel. The
    // border width and the bevel are defaults the glass theme never sets.
    const glassWindow = glass.locator('.preview-window')
    await expect(glassWindow).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.6)')
    await expect(glassWindow).toHaveCSS('border-top-width', '1px')
    await expect(glassWindow).not.toHaveCSS('box-shadow', /inset/)
    await expect(glass.locator('.preview-dock')).not.toHaveCSS('box-shadow', /inset/)

    // Retro 95: teal desktop, silver window, bevels instead of a border.
    const retroWindow = retro.locator('.preview-window')
    await expect(retro).toHaveCSS('background-color', 'rgb(0, 128, 128)')
    await expect(retroWindow).toHaveCSS('background-color', 'rgb(192, 192, 192)')
    await expect(retroWindow).toHaveCSS('border-top-width', '0px')
    await expect(retroWindow).toHaveCSS('box-shadow', /inset/)
    await expect(retro.locator('.preview-dock')).toHaveCSS('box-shadow', /inset/)

    // The frame around a swatch is chrome: the same on every swatch, taken
    // from the active theme.
    const frame = (swatch: typeof glass) =>
      swatch.evaluate((el) => {
        const style = getComputedStyle(el)
        return `${style.borderTopColor} ${style.borderTopLeftRadius}`
      })
    expect(await frame(glass)).toBe(await frame(retro))
    const activeFrame = await frame(settings.locator(`.theme-preview.${active}`))
    const ownChrome = await settings.locator('.theme-option').first().evaluate((el) => {
      const probe = document.createElement('div')
      probe.style.cssText = 'border: 1px solid var(--border-window); border-radius: var(--button-border-radius)'
      el.append(probe)
      const style = getComputedStyle(probe)
      const value = `${style.borderTopColor} ${style.borderTopLeftRadius}`
      probe.remove()
      return value
    })
    expect(activeFrame).toBe(ownChrome)
  })
}
