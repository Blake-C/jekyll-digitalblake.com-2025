/**
 * Packs the recommendation cards into columns of uneven height. The wall's
 * rows are a few pixels tall, and each item spans as many rows as its card
 * needs, so grid auto-placement puts the next card in whichever column has
 * room highest up. The cards stay in source order, which is the reading order.
 */

export default function initMasonry() {
	const wall = document.querySelector('.recommendation-wall')

	if (!wall || !('ResizeObserver' in window)) {
		return
	}

	const items = [...wall.querySelectorAll('.recommendation-wall__item')]
	let queued = false

	function layout() {
		queued = false
		wall.classList.add('is-masonry')

		const row = parseFloat(window.getComputedStyle(wall).gridAutoRows)

		if (!row) {
			return
		}

		items.forEach(item => {
			const card = item.firstElementChild
			const gap = parseFloat(window.getComputedStyle(item).paddingBottom) || 0
			const span = Math.ceil((card.getBoundingClientRect().height + gap) / row)
			item.style.gridRowEnd = `span ${span}`
		})
	}

	function queue() {
		if (!queued) {
			queued = true
			window.requestAnimationFrame(layout)
		}
	}

	// Card heights change when the webfont swaps in and when the wall's width
	// changes, and setting a span never changes a card's own height, so this
	// does not loop.
	const observer = new ResizeObserver(queue)
	items.forEach(item => observer.observe(item.firstElementChild))
	observer.observe(wall)
	queue()
}
