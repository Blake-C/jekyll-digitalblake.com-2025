import { test, expect } from '@playwright/test'

/**
 * The phone category dropdown, a <details> of links that _category-menu.js
 * makes behave like a select from the keyboard. It is hidden from the medium
 * breakpoint up, so these run at a phone width.
 */

test.use({ viewport: { width: 390, height: 844 } })

const summary = page => page.locator('.category-filter__summary')
const menu = page => page.locator('.category-filter__menu')
const option = (page, name) => page.locator('.category-filter__options a', { hasText: name })

test('ArrowDown on the closed dropdown opens it on the current category', async ({ page }) => {
	await page.goto('/category/snippets/')
	await summary(page).focus()
	await page.keyboard.press('ArrowDown')

	await expect(menu(page)).toHaveAttribute('open', '')
	await expect(option(page, 'Snippets')).toBeFocused()
})

test('the arrow keys, Home, and End move between the options', async ({ page }) => {
	await page.goto('/category/snippets/')
	await summary(page).focus()
	await page.keyboard.press('ArrowDown')

	await page.keyboard.press('ArrowDown')
	await expect(option(page, 'Notes')).toBeFocused()

	await page.keyboard.press('End')
	await expect(option(page, 'Tutorials')).toBeFocused()

	await page.keyboard.press('ArrowDown')
	await expect(option(page, 'Tutorials')).toBeFocused()

	await page.keyboard.press('Home')
	await expect(option(page, 'All')).toBeFocused()

	await page.keyboard.press('ArrowUp')
	await expect(summary(page)).toBeFocused()
})

test('Escape closes the dropdown and returns focus to it', async ({ page }) => {
	await page.goto('/articles/')
	await summary(page).focus()
	await page.keyboard.press('ArrowDown')
	await expect(option(page, 'All')).toBeFocused()

	await page.keyboard.press('Escape')
	await expect(menu(page)).not.toHaveAttribute('open', '')
	await expect(summary(page)).toBeFocused()
})

test('Enter on an option loads that category with its name as the heading', async ({ page }) => {
	await page.goto('/articles/')
	await summary(page).focus()
	await page.keyboard.press('ArrowDown')
	await page.keyboard.press('ArrowDown')
	await page.keyboard.press('Enter')

	await expect(page).toHaveURL(/\/category\/articles\/$/)
	await expect(page.locator('#all-posts-title')).toHaveText('Posts')
	await expect(summary(page)).toContainText('Posts')
})
