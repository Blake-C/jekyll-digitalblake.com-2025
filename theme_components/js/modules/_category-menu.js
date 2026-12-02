/**
 * Closes the phone category dropdown, a <details>, on a click outside it and on
 * Escape, as a select does, and Escape returns focus to its summary. The
 * listeners are on the document because the pager replaces the dropdown with
 * a new copy on every page change.
 */

const MENU = '.category-filter__menu'

export default function initCategoryMenu() {
	if (!document.querySelector(MENU)) return

	document.addEventListener('click', event => {
		document.querySelectorAll(`${MENU}[open]`).forEach(menu => {
			if (!menu.contains(event.target)) menu.removeAttribute('open')
		})
	})

	document.addEventListener('keydown', event => {
		if (event.key !== 'Escape') return
		const menu = event.target.closest?.(`${MENU}[open]`)
		if (!menu) return
		menu.removeAttribute('open')
		menu.querySelector('summary')?.focus()
	})
}
