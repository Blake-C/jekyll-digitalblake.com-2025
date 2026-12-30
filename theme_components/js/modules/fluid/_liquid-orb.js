/**
 * Milky liquid inside a glass orb. The orb's own artwork stays underneath, and
 * the liquid is shaded from the same colors, so it fades in with no visible jump.
 *
 * The orbs sit behind the page content and take no pointer events, so the
 * pointer is followed on the window and checked against each orb's box.
 */
import Flow, { RESTING_DYE } from './_flow.js'
import Simulation, { CPU_CANVAS, STEP, clamp } from './_simulation.js'

const GRID = 46
const MAX_PIXELS = 160 // The liquid is soft, so a larger orb scales this up
const MIDDLE_STOP = 0.55 // Matches the middle stop in layout/_orb.scss
const FADE_SECONDS = 0.9
const SETTLE_SECONDS = 6

// Where a point falls between the orb's first and last color, from 0 to 1. This
// repeats the radial gradient in layout/_orb.scss, so change the two together.
const depthAt = (x, y) => Math.hypot(x - 0.35, y - 0.3) / 0.75

export default class LiquidOrb extends Simulation {
	constructor(el) {
		super(SETTLE_SECONDS, STEP * 2)
		this.el = el
		this.canvas = document.createElement('canvas')
		this.canvas.className = 'orb__liquid'
		this.ctx = this.canvas.getContext('2d', CPU_CANVAS)
		this.visible = false
		this.enabled = false
		this.move = event => this.follow(event)
		new IntersectionObserver(([entry]) => {
			this.visible = entry.isIntersecting
			this.sync()
		}).observe(el)
	}

	enable(on) {
		if (on === this.enabled) return
		this.enabled = on
		if (!on) this.remove()
		this.sync()
	}

	sync() {
		const on = this.enabled && this.visible
		const method = on ? 'addEventListener' : 'removeEventListener'
		for (const type of ['pointermove', 'pointerdown']) window[method](type, this.move, { passive: true })
		this.pointer = null
		if (!on) return this.halt()
		this.setup()
		this.greet()
	}

	remove() {
		this.halt()
		this.canvas.remove()
		this.flow = null
	}

	setup() {
		if (this.flow) return
		this.el.prepend(this.canvas)
		this.pixels = Math.min(this.canvas.clientWidth, MAX_PIXELS)
		this.canvas.width = this.canvas.height = this.pixels
		this.image = this.ctx.createImageData(this.pixels, this.pixels)
		const style = getComputedStyle(this.el)
		this.stops = ['light', 'middle', 'deep'].map(name => this.parseColor(style.getPropertyValue(`--orb-${name}`)))
		this.flow = new Flow(GRID, GRID, { keep: 0.991, relax: 0 })
		this.lit = new Float32Array(GRID * GRID)
		this.blend = 0
		this.buildLens()
		this.marble()
	}

	// The browser serializes any opaque color set on fillStyle as #rrggbb.
	parseColor(value) {
		this.ctx.fillStyle = value.trim()
		return [1, 3, 5].map(i => parseInt(this.ctx.fillStyle.slice(i, i + 2), 16))
	}

	// Where each pixel reads the flow, bent as if around a ball, and its depth in
	// the orb's gradient.
	buildLens() {
		const n = this.pixels
		this.lensX = new Float32Array(n * n)
		this.lensY = new Float32Array(n * n)
		this.depth = new Float32Array(n * n)
		for (let j = 0; j < n; j++)
			for (let i = 0; i < n; i++) {
				const x = (i + 0.5) / n
				const y = (j + 0.5) / n
				const dx = x * 2 - 1
				const dy = y * 2 - 1
				const r = Math.min(Math.hypot(dx, dy), 1)
				const bend = r > 0.001 ? Math.asin(r) / (Math.PI / 2) / r : 2 / Math.PI
				const k = j * n + i
				this.lensX[k] = clamp((dx * bend * 0.5 + 0.5) * GRID, 1, GRID - 2.01)
				this.lensY[k] = clamp((dy * bend * 0.5 + 0.5) * GRID, 1, GRID - 2.01)
				this.depth[k] = depthAt(x, y)
			}
	}

	marble() {
		const { dye } = this.flow
		for (let j = 0; j < GRID; j++)
			for (let i = 0; i < GRID; i++) {
				const x = i / GRID
				const y = j / GRID
				const wave = Math.sin(x * 7 + Math.sin(y * 9) * 1.4) + Math.sin(y * 11 - x * 4 + 1)
				dye[j * GRID + i] = clamp(RESTING_DYE + wave * 0.3, 0, 1)
			}
	}

	// Two slow turning currents, one against the other.
	greet() {
		const c = GRID / 2
		const { u, v } = this.flow
		for (let j = 1; j < GRID - 1; j++)
			for (let i = 1; i < GRID - 1; i++) {
				const k = j * GRID + i
				for (const [x, y, turn] of [
					[c - 7, c - 3, 1.5],
					[c + 9, c + 7, -1.3],
				]) {
					const f = Math.exp(-((i - x) ** 2 + (j - y) ** 2) / 90) * turn
					u[k] -= (j - y) * f
					v[k] += (i - x) * f
				}
			}
		this.wake()
	}

	follow(event) {
		const box = this.canvas.getBoundingClientRect()
		const x = (event.clientX - box.left) / box.width
		const y = (event.clientY - box.top) / box.height
		const last = this.pointer
		this.pointer = { x, y }
		if (Math.hypot(x - 0.5, y - 0.5) > 0.55) return
		const pressed = event.type === 'pointerdown'
		const push = value => clamp(value * 420, -45, 45)
		const dx = pressed || !last ? 0 : push(x - last.x)
		const dy = pressed || !last ? 0 : push(y - last.y)
		const at = [x * GRID, y * GRID]
		this.flow.stir(...at, dx, pressed ? -45 : dy, { spread: 16, dye: pressed ? 0.7 : 0.16 })
		this.wake()
	}

	// Settling is timed by the clock, so a slow device stops as soon as a fast one.
	wake() {
		this.touched = performance.now()
		super.wake()
	}

	step() {
		this.idle = (performance.now() - this.touched) / 1000
		this.blend = Math.min(this.blend + STEP / FADE_SECONDS, 1)
		this.flow.step()
		this.contain()
	}

	// Stops the flow at the edge of the ball.
	contain() {
		const { u, v } = this.flow
		const c = GRID / 2
		for (let j = 0; j < GRID; j++)
			for (let i = 0; i < GRID; i++) {
				const hold = clamp((c - Math.hypot(i - c, j - c)) / 3, 0, 1)
				u[j * GRID + i] *= hold
				v[j * GRID + i] *= hold
			}
	}

	render() {
		const { flow, pixels: n, image, lensX, lensY, depth, blend, lit: relief } = this
		const [light, middle, deep] = this.stops
		const { dye } = flow
		for (let j = 1; j < GRID - 1; j++)
			for (let i = 1; i < GRID - 1; i++) {
				const k = j * GRID + i
				relief[k] = (dye[k + 1] - dye[k - 1]) * 0.56 + (dye[k + GRID] - dye[k - GRID]) * 0.88
			}
		for (let k = 0; k < n * n; k++) {
			const milk = (flow.sample(dye, lensX[k], lensY[k]) - RESTING_DYE) * blend
			const lit = flow.sample(relief, lensX[k], lensY[k]) * blend
			const t = clamp(depth[k] - milk * 0.45 - lit * 0.5, 0, 1)
			const veil = clamp(milk * 0.75 + lit * 0.7, 0, 0.7)
			const first = t < MIDDLE_STOP
			const from = first ? light : middle
			const to = first ? middle : deep
			const f = first ? t / MIDDLE_STOP : (t - MIDDLE_STOP) / (1 - MIDDLE_STOP)
			for (let c = 0; c < 3; c++) {
				const base = from[c] + (to[c] - from[c]) * f
				image.data[k * 4 + c] = base + (light[c] - base) * veil
			}
			image.data[k * 4 + 3] = 255
		}
		this.canvas.style.opacity = Math.min(blend * 4, 1)
		this.ctx.putImageData(image, 0, 0)
	}
}
