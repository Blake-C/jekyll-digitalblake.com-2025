import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

/**
 * WCAG 2.1 AA, one page of each type. axe only catches what is detectable from
 * the DOM, so a pass here is a floor and not a conformance claim. The keyboard
 * paths in nav-modal.spec.mjs and modules.spec.mjs cover what it cannot see.
 */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

const PAGES = {
	home: '/',
	post: '/2026/04/28/swiftui-vs-appkit-macos-ui-performance/',
	'case study': '/case-studies/teleport-atlas/',
	guide: '/guides/building-with-claude-code/',
	archive: '/category/articles/',
	404: '/definitely-not-a-real-page/',
}

/**
 * Prism injects the toolbar after load. prism-styles.scss shows it at full
 * opacity with no transition, and this waits for that before anything measures
 * color, since axe computes contrast against whatever partial opacity it finds.
 */
async function settleCodeToolbar(page) {
	const block = page.locator('div.code-toolbar').first()
	if ((await block.count()) === 0) return

	const toolbar = page.locator('div.code-toolbar > .toolbar').first()
	await toolbar.waitFor({ state: 'attached' })
	await expect
		.poll(() => toolbar.evaluate(element => getComputedStyle(element).opacity), {
			message: 'the Prism toolbar never settled to its resting opacity',
		})
		.toBe('1')
}

/**
 * The modal counts as visible from the first frame of its fade-in, and axe
 * reads the partial opacity as low contrast.
 */
async function settleNavModal(page) {
	await page.locator('#nav-modal').evaluate(modal =>
		Promise.all(
			modal
				.getAnimations({ subtree: true })
				.filter(animation => animation.animationName?.startsWith('nav-modal-'))
				.map(animation => animation.finished),
		),
	)
}

const summarise = violations => violations.map(v => `${v.id} (${v.impact}) on ${v.nodes.length}: ${v.help}`)

for (const [name, url] of Object.entries(PAGES)) {
	test(`the ${name} page has no WCAG 2.1 AA violations`, async ({ page }) => {
		await page.goto(url)
		await settleCodeToolbar(page)

		const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
		expect(summarise(violations), `axe violations on ${url}`).toEqual([])
	})
}

test('the code block toolbar meets contrast in the state that shows it', async ({ page }) => {
	// The toolbar is a header bar that is always shown. Hovering still checks the
	// copy button's hover colors, which the page-wide check above never sees.
	await page.goto('/case-studies/teleport-atlas/')
	await settleCodeToolbar(page)

	await page.locator('div.code-toolbar').first().hover()
	const toolbar = page.locator('div.code-toolbar > .toolbar').first()
	await expect.poll(() => toolbar.evaluate(element => getComputedStyle(element).opacity)).toBe('1')

	const { violations } = await new AxeBuilder({ page }).withTags(TAGS).include('div.code-toolbar').analyze()
	expect(summarise(violations), 'axe violations on the visible code toolbar').toEqual([])
})

test('the open nav modal has no WCAG 2.1 AA violations', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 })
	await page.goto('/')
	await page.locator('.nav-hamburger').click()
	await expect(page.locator('#nav-modal')).toBeVisible()
	await settleNavModal(page)

	const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
	expect(summarise(violations)).toEqual([])
})
