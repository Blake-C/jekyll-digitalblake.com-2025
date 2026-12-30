import { test, expect } from '@playwright/test'

/**
 * The liquid in the home page orbs. The simulations are a separate file,
 * requested only once an orb or a large button needs one. Reduced motion and the
 * pause button leave the plain orbs.
 */
const ORB = '.orb--aqua'

/** A sum of a canvas's pixels, which changes whenever its picture does. */
const picture = canvas =>
	canvas.evaluate(element => {
		const { data } = element.getContext('2d').getImageData(0, 0, element.width, element.height)
		return data.reduce((sum, value, i) => (sum + value * ((i % 9973) + 1)) % 1e9, 0)
	})

const center = (page, selector) =>
	page.locator(selector).evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }))

async function stir(page, selector) {
	const box = await page.locator(selector).boundingBox()
	const x = box.x + box.width * 0.3
	const y = box.y + box.height * 0.7
	await page.mouse.move(x, y)
	await page.mouse.move(x + box.width * 0.1, y + box.height * 0.08, { steps: 5 })
}

test('the simulations are not requested until something needs them', async ({ page }) => {
	const requests = []
	page.on('request', request => {
		if (/\/fluid\.[^/]*js/.test(request.url())) requests.push(request.url())
	})
	await page.goto('/')
	await page.waitForTimeout(500)
	expect(requests).toHaveLength(0)

	await center(page, ORB)
	await expect.poll(() => requests.length).toBe(1)
})

test('an orb fills with liquid that the pointer stirs', async ({ page }) => {
	await page.goto('/')
	await center(page, ORB)
	const canvas = page.locator(`${ORB} .orb__liquid`)
	await expect(canvas).toHaveCount(1)
	await expect.poll(() => picture(canvas)).not.toBe(0)

	// The opening swirl runs for 6 seconds, then the picture holds still.
	await expect
		.poll(
			async () => {
				const before = await picture(canvas)
				await page.waitForTimeout(300)
				return (await picture(canvas)) === before
			},
			{ timeout: 20000 },
		)
		.toBe(true)

	const settled = await picture(canvas)
	await stir(page, ORB)
	await expect.poll(() => picture(canvas)).not.toBe(settled)
})

test('pausing the animations brings back the plain orbs', async ({ page }) => {
	await page.goto('/')
	await center(page, ORB)
	await expect(page.locator(`${ORB} .orb__liquid`)).toHaveCount(1)

	await page.locator('.motion-toggle').click()
	await expect(page.locator('.orb__liquid')).toHaveCount(0)
})

test('reduced motion never requests the simulations', async ({ page }) => {
	const requests = []
	page.on('request', request => {
		if (/\/fluid\.[^/]*js/.test(request.url())) requests.push(request.url())
	})
	await page.emulateMedia({ reducedMotion: 'reduce' })
	await page.goto('/')
	await center(page, ORB)
	await page.waitForTimeout(500)
	await expect(page.locator('.orb__liquid')).toHaveCount(0)
	expect(requests).toHaveLength(0)
})
