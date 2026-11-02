import { test, expect } from '@playwright/test'

/**
 * The articles pager. Each page number is a real link, and _pager.js swaps the
 * next page in place, updates the address bar, moves focus to the heading, and
 * announces the page. These check that, the back button, and the plain-link
 * path without JavaScript.
 */

test('a page number loads that page in place and announces it', async ({ page }) => {
	await page.goto('/articles/')
	await page.locator('.pager a', { hasText: /^2$/ }).click()

	await expect(page).toHaveURL(/\/articles\/page\/2\/$/)
	await expect(page.locator('.post-listing__count')).toHaveText('Posts 8 to 13 of 43')
	await expect(page.locator('#all-posts-title')).toBeFocused()
	await expect(page.locator('[aria-live="polite"]')).toHaveText('Page 2 of 7')
	await expect(page.locator('.pager__page--current')).toHaveText('2')
})

test('the back button swaps the previous page back in', async ({ page }) => {
	await page.goto('/articles/')
	await page.locator('.pager a', { hasText: /^3$/ }).click()
	await expect(page).toHaveURL(/\/articles\/page\/3\/$/)

	await page.goBack()
	await expect(page).toHaveURL(/\/articles\/$/)
	await expect(page.locator('.post-listing__count')).toHaveText('Page 1 of 7')
})

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false })

	test('a page number is a normal link that lands on the grid', async ({ page }) => {
		await page.goto('/articles/')
		await page.locator('.pager a', { hasText: /^2$/ }).click()

		await expect(page).toHaveURL(/\/articles\/page\/2\/#all-posts$/)
		await expect(page.locator('.post-listing__count')).toHaveText('Posts 8 to 13 of 43')
	})
})
