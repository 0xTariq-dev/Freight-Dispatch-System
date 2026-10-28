import { expect, test } from '@playwright/test'

const APP_PATH = '/askolo-design-system/'

test('provides skip navigation and moves focus to the selected page heading', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(APP_PATH)
  await page.keyboard.press('Tab')

  const skipLink = page.getByRole('link', { name: 'Skip to main content' })
  await expect(skipLink).toBeFocused()
  await expect(skipLink).toBeInViewport()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
  expect(new URL(page.url()).hash).not.toContain('main-content')

  const colorRoles = page.getByRole('button', { name: 'Color roles' })
  await colorRoles.focus()
  await page.keyboard.press('Enter')
  const heading = page.getByRole('heading', {
    name: 'Color roles',
    level: 1,
  })
  await expect(heading).toBeFocused()
})

test('supports keyboard command selection, Escape, and focus restoration', async ({
  page,
}) => {
  await page.goto(`${APP_PATH}#page=command`)

  const trigger = page.getByRole('button', { name: 'Open command menu' })
  await trigger.focus()
  await page.keyboard.press('Enter')

  const dialog = page.getByRole('dialog', { name: 'Command menu' })
  const input = page.getByRole('combobox', { name: 'Search commands' })
  await expect(dialog).toBeVisible()
  await expect(input).toBeFocused()
  await expect(dialog.getByRole('button', { name: 'Close' })).toHaveAccessibleName(
    'Close',
  )

  const inputFocusRing = await input.evaluate(
    (element) => getComputedStyle(element).boxShadow,
  )
  expect(inputFocusRing).not.toBe('none')

  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(input).toBeFocused()

  const disabledItem = page.getByRole('option', { name: 'Team settings' })
  await expect(disabledItem).toHaveAttribute('aria-disabled', 'true')

  await page.keyboard.press('ArrowDown')
  const viewProfile = page.getByRole('option', { name: 'View profile' })
  await expect(viewProfile).toHaveAttribute('aria-selected', 'true')
  const selectedFocusRing = await viewProfile.evaluate(
    (element) => getComputedStyle(element).boxShadow,
  )
  expect(selectedFocusRing).not.toBe('none')
  await page.keyboard.press('Enter')

  await expect(page.getByRole('status')).toHaveText('View profile selected')
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()

  await page.keyboard.press('Enter')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
})

test('closes the mobile navigation with Escape and restores its trigger', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(APP_PATH)

  const trigger = page.getByRole('button', { name: /Browse sections/ })
  await trigger.focus()
  await page.keyboard.press('Enter')

  const navigation = page.getByRole('dialog', {
    name: 'Askolo Design System navigation',
  })
  await expect(navigation).toBeVisible()
  await expect(
    navigation.getByRole('button', { name: 'Close' }),
  ).toHaveAccessibleName('Close')

  await page.keyboard.press('Escape')
  await expect(navigation).toBeHidden()
  await expect(trigger).toBeFocused()
})

test('keeps the navigation and content usable without horizontal overflow at common widths', async ({
  page,
}) => {
  await page.goto(APP_PATH)

  const sidebar = page.locator('aside.askolo-glass-sidebar')
  const mobileTrigger = page.getByRole('button', { name: /Browse sections/ })
  for (const { width, height, isMobile } of [
    { width: 390, height: 844, isMobile: true },
    { width: 768, height: 1024, isMobile: false },
    { width: 1280, height: 720, isMobile: false },
  ]) {
    await page.setViewportSize({ width, height })
    if (isMobile) {
      await expect(mobileTrigger).toBeVisible()
      await expect(sidebar).toBeHidden()
    } else {
      await expect(mobileTrigger).toBeHidden()
      await expect(sidebar).toBeVisible()
    }
    const scrollWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    )
    expect(scrollWidth).toBeLessThanOrEqual(width)
  }
})

test('disables dialog and sheet motion when reduced motion is requested', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`${APP_PATH}#page=dialog`)
  await page.getByRole('button', { name: 'Edit profile' }).click()

  const dialog = page.getByRole('dialog', { name: 'Edit profile' })
  await expect(dialog).toBeVisible()
  const dialogMotion = await dialog.evaluate((element) => {
    const style = getComputedStyle(element)
    return {
      animationName: style.animationName,
      transitionProperty: style.transitionProperty,
    }
  })
  expect(dialogMotion.animationName).toBe('none')
  expect(dialogMotion.transitionProperty).toBe('none')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(APP_PATH)
  await page.getByRole('button', { name: /Browse sections/ }).click()
  const navigation = page.getByRole('dialog', {
    name: 'Askolo Design System navigation',
  })
  await expect(navigation).toBeVisible()
  const sheetMotion = await navigation.evaluate((element) => {
    const style = getComputedStyle(element)
    return {
      animationName: style.animationName,
      transitionProperty: style.transitionProperty,
    }
  })
  expect(sheetMotion.animationName).toBe('none')
  expect(sheetMotion.transitionProperty).toBe('none')
})