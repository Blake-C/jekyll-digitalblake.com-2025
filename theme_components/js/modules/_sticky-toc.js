/**
 * Makes the sidebar "On this page" box follow the reader, but only when the
 * whole box fits in the window. A box taller than the window would keep its
 * last links off screen for the length of the article, so it scrolls with the
 * page instead. The box stops at the end of the article because the sidebar
 * ends there.
 */

const STICKY_CLASS = 'toc--sticky'

export default function initStickyToc() {
	const toc = document.querySelector('.toc--box')

	if (!toc || !('ResizeObserver' in window)) {
		return
	}

	let queued = false

	function update() {
		queued = false

		// The class sets `top`, so it is applied before the offset is read.
		toc.classList.add(STICKY_CLASS)
		const top = parseFloat(window.getComputedStyle(toc).top) || 0
		const fits = toc.offsetHeight + top * 2 <= window.innerHeight

		toc.classList.toggle(STICKY_CLASS, fits)
	}

	function queue() {
		if (!queued) {
			queued = true
			window.requestAnimationFrame(update)
		}
	}

	new ResizeObserver(queue).observe(toc)
	window.addEventListener('resize', queue, { passive: true })
}
