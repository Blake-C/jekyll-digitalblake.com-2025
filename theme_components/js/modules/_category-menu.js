/**
 * Makes the phone category dropdown, a <details> of links, behave like a
 * select from the keyboard and pointer:
 *
 * - A click outside it closes it.
 * - Escape closes it and returns focus to its summary.
 * - ArrowDown or ArrowUp on the summary opens it and focuses the current
 *   category, or the first link when none is current.
 * - ArrowDown and ArrowUp move between the links, and ArrowUp on the first
 *   link returns to the summary. Home and End move to the first and last link.
 *
 * Tab and Enter keep their default behavior, since the options are real links.
 * The listeners are on the document because the pager replaces the dropdown
 * with a new copy on every page change.
 */

const MENU = '.category-filter__menu'
const LINK = '.category-filter__options a'
const NAV_KEYS = ['ArrowDown', 'ArrowUp', 'Home', 'End']

function focusFromSummary(menu, key) {
	const links = [...menu.querySelectorAll(LINK)]
	const current = menu.querySelector(`${LINK}[aria-current]`)
	const fallback = key === 'ArrowUp' ? links.at(-1) : links[0]
	menu.setAttribute('open', '')
	;(current ?? fallback)?.focus()
}

function focusFromLink(menu, link, key) {
	const links = [...menu.querySelectorAll(LINK)]
	const index = links.indexOf(link)

	if (key === 'Home') links[0].focus()
	else if (key === 'End') links.at(-1).focus()
	else if (key === 'ArrowDown') links[Math.min(index + 1, links.length - 1)].focus()
	else if (index === 0) menu.querySelector('summary').focus()
	else links[index - 1].focus()
}

export default function initCategoryMenu() {
	if (!document.querySelector(MENU)) return

	document.addEventListener('click', event => {
		document.querySelectorAll(`${MENU}[open]`).forEach(menu => {
			if (!menu.contains(event.target)) menu.removeAttribute('open')
		})
	})

	document.addEventListener('keydown', event => {
		const menu = event.target.closest?.(MENU)
		if (!menu) return

		if (event.key === 'Escape' && menu.open) {
			menu.removeAttribute('open')
			menu.querySelector('summary')?.focus()
			return
		}

		if (!NAV_KEYS.includes(event.key)) return

		const link = event.target.closest(LINK)
		if (link) {
			event.preventDefault()
			focusFromLink(menu, link, event.key)
		} else if (event.target.matches('summary') && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
			event.preventDefault()
			focusFromSummary(menu, event.key)
		}
	})
}
