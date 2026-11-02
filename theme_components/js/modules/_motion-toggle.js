/**
 * The footer's "Pause animations" button. It switches data-motion on <html>
 * between "running" and "paused", which layout/_motion.scss reads, and saves
 * the choice so the inline script in _includes/head.html applies it before the
 * next page paints.
 */

const STORAGE_KEY = 'motion'

function save(paused) {
	try {
		if (paused) localStorage.setItem(STORAGE_KEY, 'paused')
		else localStorage.removeItem(STORAGE_KEY)
	} catch {
		// Storage is blocked. The choice still applies to this page.
	}
}

export default function initMotionToggle() {
	const button = document.querySelector('.motion-toggle')
	if (!button) return

	const root = document.documentElement
	const sync = () => button.setAttribute('aria-pressed', String(root.dataset.motion === 'paused'))

	sync()
	button.hidden = false

	button.addEventListener('click', () => {
		const paused = root.dataset.motion !== 'paused'
		root.dataset.motion = paused ? 'paused' : 'running'
		save(paused)
		sync()
	})
}
