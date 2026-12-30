/**
 * Puts liquid in the glass orbs. Each one starts once the page has loaded and the
 * orb is close to the screen.
 */
import { loadFluid, motionAllowed, onMotionChange } from './_fluid'

const NEAR = '200px'

export default function initLiquidOrbs() {
	const elements = document.querySelectorAll('.orb')
	if (!elements.length) return

	const orbs = new Map()
	const near = new Set()

	async function sync() {
		const on = motionAllowed()
		for (const orb of orbs.values()) orb.enable(on)
		if (!on || !near.size) return
		const fluid = await loadFluid()
		if (!fluid || !motionAllowed()) return
		for (const el of near) {
			near.delete(el)
			const orb = new fluid.LiquidOrb(el)
			orbs.set(el, orb)
			orb.enable(true)
		}
	}

	function watch() {
		const observer = new IntersectionObserver(
			entries => {
				for (const { isIntersecting, target } of entries) {
					if (!isIntersecting) continue
					observer.unobserve(target)
					near.add(target)
				}
				if (near.size) sync()
			},
			{ rootMargin: NEAR },
		)
		for (const el of elements) observer.observe(el)
		onMotionChange(sync)
	}

	if (document.readyState === 'complete') watch()
	else addEventListener('load', watch, { once: true })
}
