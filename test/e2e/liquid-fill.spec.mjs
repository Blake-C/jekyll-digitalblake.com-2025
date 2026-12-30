import { test, expect } from '@playwright/test'

/**
 * The liquid that fills a large button on hover or keyboard focus. Small
 * buttons, reduced motion, the pause button, and a page without JavaScript all
 * get the plain color change instead.
 */
const LARGE = '.hero__actions .pill--dark'

/** The share of the canvas that liquid covers, from 0 to 1. */
const filled = button =>
	button.evaluate(element => {
		const canvas = element.querySelector('.pill__liquid')
		if (!canvas) return 0
		const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
		let covered = 0
		for (let i = 3; i < data.length; i += 4) if (data[i]) covered++
		return covered / (data.length / 4)
	})

const background = button => button.evaluate(element => getComputedStyle(element).backgroundColor)

test('a large button fills on hover and drains when the pointer leaves', async ({ page }) => {
	await page.goto('/')
	const button = page.locator(LARGE)

	await button.hover()
	await expect.poll(() => filled(button)).toBe(1)

	await page.mouse.move(0, 0)
	await expect.poll(() => filled(button)).toBe(0)
})

test('keyboard focus fills a large button and blur drains it', async ({ page }) => {
	await page.goto('/')
	const button = page.locator(LARGE)

	await page.keyboard.press('Tab')
	await button.focus()
	await expect.poll(() => filled(button)).toBe(1)

	await button.blur()
	await expect.poll(() => filled(button)).toBe(0)
})

test('a small button changes without liquid', async ({ page }) => {
	await page.goto('/coding-projects/')
	const button = page.locator('.pill--dark.pill--small').first()
	const before = await background(button)

	await button.hover()
	await expect.poll(() => background(button)).not.toBe(before)
	await expect(page.locator('.pill--small .pill__liquid, .pill--small.pill--liquid')).toHaveCount(0)
})

test('pausing the animations removes the liquid and keeps the color change', async ({ page }) => {
	await page.goto('/')
	const button = page.locator(LARGE)
	const before = await background(button)
	await button.hover()
	await expect(button.locator('.pill__liquid')).toHaveCount(1)

	await page.locator('.motion-toggle').click()
	await expect(page.locator('.pill__liquid, .pill--liquid')).toHaveCount(0)

	await button.hover()
	await expect.poll(() => background(button)).not.toBe(before)
	await expect(page.locator('.pill__liquid')).toHaveCount(0)
})

test('reduced motion gets the color change with no liquid', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' })
	await page.goto('/')
	const button = page.locator(LARGE)
	const before = await background(button)

	await button.hover()
	await expect.poll(() => background(button)).not.toBe(before)
	await expect(page.locator('.pill__liquid, .pill--liquid')).toHaveCount(0)
})

test('labels reach 4.5:1 on the deepest and lightest liquid', async ({ page }) => {
	await page.goto('/')
	await page.locator(LARGE).hover()
	await expect(page.locator('.pill--liquid').first()).toBeAttached()
	const ratios = await page.evaluate(() => {
		const luminance = color => {
			const context = document.createElement('canvas').getContext('2d')
			context.fillStyle = color
			context.fillRect(0, 0, 1, 1)
			const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map(channel => {
				const value = channel / 255
				return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
			})
			return 0.2126 * r + 0.7152 * g + 0.0722 * b
		}
		return [...document.querySelectorAll('.pill--liquid')].flatMap(button => {
			const style = getComputedStyle(button)
			const label = luminance(style.color)
			return ['--liquid-deep', '--liquid-light'].map(name => {
				const liquid = luminance(style.getPropertyValue(name).trim())
				return (Math.max(label, liquid) + 0.05) / (Math.min(label, liquid) + 0.05)
			})
		})
	})

	expect(ratios.length).toBeGreaterThan(0)
	expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5)
})

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false })

	test('large buttons get the color change', async ({ page }) => {
		await page.goto('/')
		const button = page.locator(LARGE)
		const before = await background(button)

		await button.hover()
		await expect.poll(() => background(button)).not.toBe(before)
	})
})
