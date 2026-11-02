import { test, expect } from '@playwright/test'

/**
 * The drifting clouds and bobbing orbs. WCAG 2.2.2 requires a way to pause
 * motion that runs longer than five seconds, so these check the pause button,
 * that the choice survives a reload, and that nothing moves when the system
 * asks for reduced motion or JavaScript is off.
 */

const cloudAnimations = page =>
	page.evaluate(() =>
		[...document.querySelectorAll('.sky__cloud, .portrait__cloud, .orb')].flatMap(element =>
			element.getAnimations().map(animation => animation.playState),
		),
	)

test('the clouds and orbs move, and the footer button pauses them across a reload', async ({ page }) => {
	await page.goto('/')
	const toggle = page.locator('.motion-toggle')

	await expect(toggle).toBeVisible()
	await expect(toggle).toHaveAttribute('aria-pressed', 'false')
	const running = await cloudAnimations(page)
	expect(running.length, 'no decorative animation is running').toBeGreaterThan(0)
	expect(running.every(state => state === 'running')).toBe(true)

	await toggle.click()
	await expect(toggle).toHaveAttribute('aria-pressed', 'true')
	expect((await cloudAnimations(page)).every(state => state === 'paused')).toBe(true)

	await page.reload()
	await expect(page.locator('html')).toHaveAttribute('data-motion', 'paused')
	await expect(page.locator('.motion-toggle')).toHaveAttribute('aria-pressed', 'true')
	expect((await cloudAnimations(page)).every(state => state === 'paused')).toBe(true)

	await page.locator('.motion-toggle').click()
	expect((await cloudAnimations(page)).every(state => state === 'running')).toBe(true)
})

test('nothing moves and the button is hidden when reduced motion is requested', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' })
	await page.goto('/')

	expect(await cloudAnimations(page)).toEqual([])
	await expect(page.locator('.motion-toggle')).toBeHidden()
})

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false })

	test('nothing moves, since the pause button cannot work', async ({ page }) => {
		await page.goto('/')

		const animated = await page.evaluate(
			() =>
				[...document.querySelectorAll('.sky__cloud, .portrait__cloud, .orb')].filter(
					element => getComputedStyle(element).animationName !== 'none',
				).length,
		)
		expect(animated).toBe(0)
		await expect(page.locator('.motion-toggle')).toBeHidden()
	})
})
