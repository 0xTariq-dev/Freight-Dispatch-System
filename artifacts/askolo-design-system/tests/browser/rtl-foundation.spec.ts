import { expect, test } from '@playwright/test'

const APP_PATH = '/askolo-design-system/'

test('switches the design-system preview between English LTR and Arabic RTL', async ({
  page,
}) => {
  await page.goto(APP_PATH)

  const root = page.locator('html')
  const directionControls = page.getByRole('group', {
    name: 'Preview language and direction',
  })
  const english = directionControls.getByRole('button', {
    name: 'English · LTR',
  })
  const arabic = directionControls.getByRole('button', {
    name: 'العربية · RTL',
  })

  await expect(root).toHaveAttribute('lang', 'en')
  await expect(root).toHaveAttribute('dir', 'ltr')
  await expect(english).toHaveAttribute('aria-pressed', 'true')

  await arabic.click()
  await expect(root).toHaveAttribute('lang', 'ar')
  await expect(root).toHaveAttribute('dir', 'rtl')
  await expect(arabic).toHaveAttribute('aria-pressed', 'true')
  await expect(arabic).toBeFocused()

  await english.focus()
  await page.keyboard.press('Space')
  await expect(root).toHaveAttribute('lang', 'en')
  await expect(root).toHaveAttribute('dir', 'ltr')
  await expect(english).toHaveAttribute('aria-pressed', 'true')

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1280, height: 900 },
  ]) {
    await page.setViewportSize(viewport)
    for (const [button, language, direction] of [
      [arabic, 'ar', 'rtl'],
      [english, 'en', 'ltr'],
    ] as const) {
      await button.click()
      await expect(root).toHaveAttribute('lang', language)
      await expect(root).toHaveAttribute('dir', direction)
      const pageWidth = await page.evaluate(() => ({
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
      }))
      expect(pageWidth.scrollWidth).toBeLessThanOrEqual(pageWidth.clientWidth)
    }
  }
})