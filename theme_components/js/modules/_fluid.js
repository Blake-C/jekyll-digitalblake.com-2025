/**
 * Loads the fluid simulations the first time something needs them, so they add
 * nothing to the page load. _includes/sub-footer.html puts the file's URL on
 * the main script's tag.
 */
const { fluidSrc } = document.currentScript?.dataset ?? {}
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
let request

// Resolves to undefined when the file fails to load, which leaves the plain
// styles in place, and the next call tries again.
export function loadFluid() {
	request ??= import(new URL(fluidSrc, location.href).href).catch(() => {
		request = undefined
	})
	return request
}

export const motionAllowed = () => document.documentElement.dataset.motion === 'running' && !reduced.matches

export function onMotionChange(callback) {
	reduced.addEventListener('change', callback)
	new MutationObserver(callback).observe(document.documentElement, { attributeFilter: ['data-motion'] })
}
