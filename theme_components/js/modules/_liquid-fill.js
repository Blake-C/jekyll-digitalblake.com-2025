/**
 * Fills a large button with liquid on hover or keyboard focus. Small buttons
 * keep the color change in helpers/_buttons.scss, and so does every button
 * under reduced motion, with the footer's pause button pressed, or until the
 * simulation has loaded.
 */
import { loadFluid, motionAllowed, onMotionChange } from './_fluid'

export default function initLiquidFill() {
	const buttons = [...document.querySelectorAll('.pill:not(.pill--small)')]
	if (!buttons.length) return

	const fills = new Map()

	function sync() {
		const on = motionAllowed()
		for (const [el, fill] of fills) {
			el.classList.toggle('pill--liquid', on)
			if (!on) fill.clear()
		}
	}

	async function prepare() {
		const fluid = await loadFluid()
		if (!fluid || fills.size) return
		for (const el of buttons) fills.set(el, new fluid.LiquidFill(el))
		sync()
	}

	for (const el of buttons) {
		let hovered = false
		let focused = false

		const local = event => {
			const box = el.getBoundingClientRect()
			return [event.clientX - box.left, event.clientY - box.top]
		}
		const start = async x => {
			if (!motionAllowed()) return
			if (!fills.size) await prepare()
			if ((hovered || focused) && motionAllowed()) fills.get(el)?.start(x)
		}
		const release = () => {
			if (!hovered && !focused) fills.get(el)?.stop()
		}

		el.addEventListener('pointerenter', event => {
			hovered = true
			start(local(event)[0])
		})
		el.addEventListener('pointermove', event => {
			if (motionAllowed()) fills.get(el)?.stir(...local(event), event.movementX, event.movementY)
		})
		el.addEventListener('pointerleave', () => {
			hovered = false
			release()
		})
		el.addEventListener('focus', () => {
			focused = el.matches(':focus-visible')
			if (focused) start()
		})
		el.addEventListener('blur', () => {
			focused = false
			release()
		})
	}

	onMotionChange(sync)
}
