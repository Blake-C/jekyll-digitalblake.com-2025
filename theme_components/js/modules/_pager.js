/**
 * Loads another page of the "All Posts" grid in place. Each page number stays
 * a real link to a static page, so this only runs on a plain left click and
 * falls back to a normal page load if anything fails.
 *
 * After the swap it updates the address bar with pushState, moves focus to the
 * "All Posts" heading, and announces the new page through a live region, since
 * a screen reader gets no other signal that the content changed (WCAG 4.1.3,
 * Status Messages).
 */

const SECTION_ID = 'all-posts'

let currentPath = window.location.pathname
let status = null

function statusRegion() {
	if (status) return status
	status = document.createElement('p')
	status.className = 'show-for-sr'
	status.setAttribute('aria-live', 'polite')
	document.getElementById(SECTION_ID).after(status)
	return status
}

async function load(url, push) {
	const target = new URL(url, window.location.href)
	target.hash = ''

	try {
		const response = await fetch(target)
		if (!response.ok) throw new Error(`HTTP ${response.status}`)

		const doc = new DOMParser().parseFromString(await response.text(), 'text/html')
		const next = doc.getElementById(SECTION_ID)
		const current = document.getElementById(SECTION_ID)
		if (!next || !current) throw new Error('no post grid in the response')

		current.replaceWith(document.adoptNode(next))
		document.title = doc.title
		currentPath = target.pathname
		if (push) window.history.pushState({}, '', target.pathname)

		const heading = next.querySelector('h2')
		const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
		next.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' })
		heading?.focus({ preventScroll: true })

		const page = next.querySelector('.pager__page--current')?.textContent
		const total = next.querySelectorAll('.pager__page').length
		if (page) statusRegion().textContent = `Page ${page} of ${total}`
	} catch {
		window.location.href = url
	}
}

export default function initPager() {
	if (!document.getElementById(SECTION_ID)) return

	document.addEventListener('click', event => {
		const link = event.target.closest(`#${SECTION_ID} .pager a`)
		if (!link) return
		if (event.defaultPrevented || event.button !== 0) return
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

		event.preventDefault()
		load(link.href, true)
	})

	// Following #all-posts on a full load also adds a history entry, so only a
	// change of path means another page of posts.
	window.addEventListener('popstate', () => {
		if (window.location.pathname !== currentPath) load(window.location.href, false)
	})
}
