import { expect, test } from '@playwright/test'

const APP_PATH = '/askolo-design-system/'

const PALETTES = [
  'Open Spectrum',
  'Quiet Lilac',
  'Warm Paper',
  'Blue Horizon',
] as const

test('offers two coordinated surface choices per palette and appearance mode', async ({
  page,
}) => {
  await page.goto(`${APP_PATH}#page=theme-system`)
  await expect(
    page.getByRole('heading', { name: 'Palette and background options' }),
  ).toBeVisible()

  for (const mode of ['light', 'dark'] as const) {
    const modeLabel = mode === 'light' ? 'Light' : 'Dark'
    await page.getByRole('button', { name: modeLabel, exact: true }).click()

    const surfaceControl = page.getByLabel(`Background option (${mode})`)
    await surfaceControl.click()
    await expect(page.getByRole('option')).toHaveCount(2)
    await page.keyboard.press('Escape')

    for (const palette of PALETTES) {
      const soft = page.getByRole('button', {
        name: `Use Soft ${mode} background for ${palette}`,
      })
      const tinted = page.getByRole('button', {
        name: `Use Tinted ${mode} background for ${palette}`,
      })
      await expect(soft).toBeVisible()
      await expect(tinted).toBeVisible()

      const softBackground = await soft
        .locator('.bg-background')
        .evaluate((element) => getComputedStyle(element).backgroundColor)
      const tintedBackground = await tinted
        .locator('.bg-background')
        .evaluate((element) => getComputedStyle(element).backgroundColor)
      expect(softBackground).not.toBe(tintedBackground)
    }
  }

  await page.getByRole('button', { name: 'Light', exact: true }).click()
  await page
    .getByRole('button', {
      name: 'Use Tinted light background for Open Spectrum',
    })
    .click()
  await expect(page.locator('html')).toHaveAttribute(
    'data-askolo-theme',
    'openSpectrum',
  )
  await expect(page.locator('html')).toHaveAttribute(
    'data-askolo-surface-style',
    'tinted',
  )

  await page.getByRole('button', { name: 'Dark', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute(
    'data-askolo-surface-style',
    'soft',
  )
  await page
    .getByRole('button', {
      name: 'Use Tinted dark background for Open Spectrum',
    })
    .click()
  await expect(page.locator('html')).toHaveAttribute(
    'data-askolo-surface-style',
    'tinted',
  )

  await page.getByRole('button', { name: 'Light', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute(
    'data-askolo-surface-style',
    'tinted',
  )
})

test('keeps the theme chooser within phone, tablet, and desktop widths', async ({
  page,
}) => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1280, height: 900 },
  ]) {
    await page.setViewportSize(viewport)
    await page.goto(`${APP_PATH}#page=theme-system`)
    await expect(
      page.getByRole('heading', { name: 'Palette and background options' }),
    ).toBeVisible()

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    )
    expect(hasHorizontalOverflow).toBe(false)
    await expect(
      page.getByRole('button', {
        name: 'Use Soft light background for Blue Horizon',
      }),
    ).toBeVisible()
  }
})