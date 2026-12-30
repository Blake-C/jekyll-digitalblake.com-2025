import { readdirSync } from 'node:fs'
import { test, expect } from '@playwright/test'

/**
 * The articles pager. Each page number is a real link, and _pager.js swaps the
 * next page in place, updates the address bar, moves focus to the heading, and
 * announces the page. These check that, the back button, and the plain-link
 * path without JavaScript.
 */

const POSTS_PER_PAGE = 6
const POSTS_IN_HERO = 1
const POST_COUNT = readdirSync(new URL('../../_posts/', import.meta.url)).filter(name => name.endsWith('.md')).length
const PAGE_COUNT = Math.ceil((POST_COUNT - POSTS_IN_HERO) / POSTS_PER_PAGE)

test('a page number loads that page in place and announces it', async ({ page }) => {
	await page.goto('/articles/')
	await page.locator('.pager a', { hasText: /^2$/ }).click()

	await expect(page).toHaveURL(/\/articles\/page\/2\/$/)
	await expect(page.locator('.post-listing__count')).toHaveText(`Posts 8 to 13 of ${POST_COUNT}`)
	await expect(page.locator('#all-posts-title')).toBeFocused()
	await expect(page.locator('[aria-live="polite"]')).toHaveText(`Page 2 of ${PAGE_COUNT}`)
	await expect(page.locator('.pager__page--current')).toHaveText('2')
})

test('the back button swaps the previous page back in', async ({ page }) => {
	await page.goto('/articles/')
	await page.locator('.pager a', { hasText: /^3$/ }).click()
	await expect(page).toHaveURL(/\/articles\/page\/3\/$/)

	await page.goBack()
	await expect(page).toHaveURL(/\/articles\/$/)
	await expect(page.locator('.post-listing__count')).toHaveText(`Page 1 of ${PAGE_COUNT}`)
})

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false })

	test('a page number is a normal link that lands on the grid', async ({ page }) => {
		await page.goto('/articles/')
		await page.locator('.pager a', { hasText: /^2$/ }).click()

		await expect(page).toHaveURL(/\/articles\/page\/2\/#all-posts$/)
		await expect(page.locator('.post-listing__count')).toHaveText(`Posts 8 to 13 of ${POST_COUNT}`)
	})
})
