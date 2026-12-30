/**
 * Fills a large button with liquid from the point where the pointer enters, and
 * drains it when the pointer or keyboard focus leaves. Moving the pointer stirs
 * it. Small buttons keep the color change in helpers/_buttons.scss, and so does
 * every button under reduced motion or the footer's pause button.
 *
 * Two simulations run on each step. The surface is a grid of heights joined by
 * the wave equation, drawn as if seen from slightly above. The swirls inside
 * are a 2D incompressible flow that carries a lighter dye, solved with the
 * method in Jos Stam's "Stable Fluids".
 */

const CELL = 3 // Grid cell size in CSS pixels
const ROWS = 8 // Surface rows from the back edge to the front
const ROW_TILT = 1.7 // Pixels each row sits above the one in front of it
const STEP = 1 / 60
const SURFACE_SUBSTEPS = 3 // The wave equation is unstable at one step per frame
const OVERFILL = 22 // Pixels past the button's edge, so no wave shows at rest
const MAX_CATCH_UP = 0.25 // Seconds simulated in one frame, so a slow frame does not slow the fill
const SETTLE_SECONDS = 2.2
const RESTING_DYE = 0.4

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

class LiquidFill {
	constructor(el) {
		this.el = el
		this.canvas = document.createElement('canvas')
		this.canvas.className = 'pill__liquid'
		this.canvas.setAttribute('aria-hidden', 'true')
		this.ctx = this.canvas.getContext('2d')
		this.active = false
		this.running = false
	}

	// Runs on every start, and rebuilds only when the button has changed size.
	setup() {
		const { clientWidth: w, clientHeight: h } = this.el
		if (this.w === w && this.h === h) return
		Object.assign(this, { w, h, scale: Math.min(devicePixelRatio || 1, 2) })
		this.el.prepend(this.canvas)
		this.canvas.width = Math.round(w * this.scale)
		this.canvas.height = Math.round(h * this.scale)
		this.image = this.ctx.createImageData(this.canvas.width, this.canvas.height)
		this.nx = Math.ceil(w / CELL) + 2
		this.ny = Math.ceil(h / CELL) + 2
		const n = this.nx * this.ny
		for (const k of ['u', 'v', 'dye', 'tmpA', 'tmpB', 'p', 'div', 'curl']) this[k] = new Float32Array(n)
		this.dye.fill(RESTING_DYE)
		this.height = new Float32Array(this.nx * ROWS)
		this.speed = new Float32Array(this.nx * ROWS)
		const style = getComputedStyle(this.el)
		for (const k of ['deep', 'light', 'shine']) this[k] = this.parseColor(style.getPropertyValue(`--liquid-${k}`))
		this.level = -OVERFILL
		this.rise = 0
		this.idle = 0
		this.time = 0
		this.jetX = w / 2
		this.buildLens()
	}

	// Rim lighting for the pill shape, and a mask that keeps bright
	// highlights off the label and its icon so its contrast holds during the motion.
	buildLens() {
		const { w, h, scale } = this
		const W = this.canvas.width
		const H = this.canvas.height
		this.rimTop = new Float32Array(W * H)
		this.rimBottom = new Float32Array(W * H)
		this.shineMask = new Float32Array(W * H)
		const { paddingLeft, paddingRight } = getComputedStyle(this.el)
		const labelStart = parseFloat(paddingLeft)
		const labelEnd = w - parseFloat(paddingRight)
		const r = h / 2
		for (let j = 0; j < H; j++)
			for (let i = 0; i < W; i++) {
				const x = (i + 0.5) / scale
				const y = (j + 0.5) / scale
				const dx = x - clamp(x, r, w - r)
				const dy = y - r
				const len = Math.hypot(dx, dy) || 1
				const d = Math.max(0, r - len)
				const k = j * W + i
				this.rimTop[k] = Math.exp(-d / 3.2) * Math.max(0, -dy / len) * 0.75
				this.rimBottom[k] = Math.exp(-d / 5) * Math.max(0, dy / len) * 0.5
				const out = Math.max(labelStart - x, x - labelEnd, Math.abs(y - r) - 10)
				this.shineMask[k] = clamp(out / 16, 0, 1) ** 1.5
			}
	}

	// The browser serializes any opaque color set on fillStyle as #rrggbb.
	parseColor(value) {
		this.ctx.fillStyle = value.trim()
		return [1, 3, 5].map(i => parseInt(this.ctx.fillStyle.slice(i, i + 2), 16))
	}

	start(x) {
		this.setup()
		const entering = !this.active
		this.active = true
		this.jetX = clamp(x ?? this.w / 2, this.h / 2, this.w - this.h / 2)
		if (entering) {
			const side = this.jetX < this.w / 2 ? -1 : 1
			for (let k = 0; k < this.speed.length; k++) this.speed[k] += side * ((k % this.nx) / this.nx - 0.5) * 150
		}
		this.wake()
	}

	stop() {
		if (!this.w) return
		this.active = false
		this.wake()
	}

	clear() {
		this.active = false
		this.running = false
		cancelAnimationFrame(this.request)
		this.w = 0
		this.canvas.remove()
	}

	wake() {
		this.idle = 0
		if (this.running) return
		this.running = true
		this.last = performance.now()
		this.debt = 0
		this.request = requestAnimationFrame(t => this.frame(t))
	}

	frame(now) {
		this.debt = Math.min(this.debt + (now - this.last) / 1000, MAX_CATCH_UP)
		this.last = now
		while (this.debt >= STEP) {
			this.step()
			this.debt -= STEP
		}
		this.render()
		this.running = this.idle < SETTLE_SECONDS
		if (this.running) this.request = requestAnimationFrame(t => this.frame(t))
	}

	stir(x, y, dx, dy) {
		if (!this.w) return
		this.wake()
		const { nx, ny, u, v, dye } = this
		const gx = x / CELL + 1
		const gy = y / CELL + 1
		dx = clamp(dx, -14, 14)
		dy = clamp(dy, -14, 14)
		for (let j = 1; j < ny - 1; j++)
			for (let i = 1; i < nx - 1; i++) {
				const f = Math.exp(-((i - gx) ** 2 + (j - gy) ** 2) / 7)
				if (f < 0.01) continue
				const k = j * nx + i
				u[k] += dx * 5 * f
				v[k] += dy * 5 * f
				dye[k] += (1 - dye[k]) * f * 0.25
			}
		for (let z = 0; z < ROWS; z++)
			for (let i = 0; i < nx; i++) {
				const push = Math.exp(-((i - gx) ** 2) / 14)
				this.speed[z * nx + i] += ((i / nx - 0.5) * dx * 5 - dy * 5 * push) * (0.6 + (0.4 * z) / ROWS)
			}
	}

	step() {
		this.time += STEP
		const target = this.active ? this.h + OVERFILL : -OVERFILL
		this.rise += ((target - this.level) * 13 - this.rise * 6.4) * STEP
		this.level += this.rise * STEP
		if (Math.abs(target - this.level) < 0.6) this.idle += STEP
		this.stepSurface()
		this.stepFlow()
	}

	stepSurface() {
		const { nx, height: h, speed: s } = this
		const n = nx * ROWS
		const jet = this.jetX / CELL + 1
		const inflow = clamp(this.rise / 100, -0.6, 1)
		const dt = STEP / SURFACE_SUBSTEPS
		for (let q = 0; q < SURFACE_SUBSTEPS; q++) {
			for (let z = 0; z < ROWS; z++)
				for (let i = 0; i < nx; i++) {
					const k = z * nx + i
					const c = h[k]
					const lap =
						(i ? h[k - 1] : c) +
						(i < nx - 1 ? h[k + 1] : c) +
						(z ? h[k - nx] : c) +
						(z < ROWS - 1 ? h[k + nx] : c) -
						4 * c
					const jetPush = Math.exp(-((i - jet) ** 2 / 22 + (z - 4.5) ** 2 / 9)) * 1900 * inflow
					const chop = Math.sin(i * 0.55 + this.time * 11 + z * 0.9) * 130 * Math.abs(inflow)
					s[k] += (lap * 2600 - c * 18 + jetPush + chop) * dt
					s[k] *= 1 - 1.7 * dt
				}
			let mean = 0
			for (let k = 0; k < n; k++) mean += h[k] += s[k] * dt
			mean /= n
			for (let k = 0; k < n; k++) h[k] = clamp(h[k] - mean, -15, 15)
		}
	}

	stepFlow() {
		const { nx, ny, u, v, dye, curl } = this
		const jet = this.jetX / CELL + 1
		const inflow = clamp(this.rise / 100, -0.6, 1)
		const wobble = Math.sin(this.time * 9) * 1.6
		for (let j = ny - 6; j < ny - 1; j++)
			for (let i = 1; i < nx - 1; i++) {
				const f = Math.exp(-((i - jet - wobble) ** 2) / 6)
				const k = j * nx + i
				v[k] -= f * 17 * inflow
				u[k] += Math.sin(i * 0.8 + this.time * 7) * 0.9 * inflow
				if (inflow > 0) dye[k] += (1 - dye[k]) * f * 0.5 * inflow
			}
		for (let j = 1; j < ny - 1; j++)
			for (let i = 1; i < nx - 1; i++) {
				const k = j * nx + i
				curl[k] = (v[k + 1] - v[k - 1] - u[k + nx] + u[k - nx]) / 2
			}
		for (let j = 2; j < ny - 2; j++)
			for (let i = 2; i < nx - 2; i++) {
				const k = j * nx + i
				const gx = Math.abs(curl[k + 1]) - Math.abs(curl[k - 1])
				const gy = Math.abs(curl[k + nx]) - Math.abs(curl[k - nx])
				const len = Math.hypot(gx, gy) + 1e-4
				u[k] += (gy / len) * curl[k] * 15 * STEP
				v[k] -= (gx / len) * curl[k] * 15 * STEP
			}
		this.project()
		this.tmpA.set(u)
		this.tmpB.set(v)
		this.advect(u, this.tmpA, this.tmpA, this.tmpB, 0.988)
		this.advect(v, this.tmpB, this.tmpA, this.tmpB, 0.988)
		this.project()
		this.tmpA.set(dye)
		this.advect(dye, this.tmpA, u, v, 1)
		for (let k = 0; k < dye.length; k++) dye[k] += (RESTING_DYE - dye[k]) * 0.005
	}

	advect(out, src, u, v, keep) {
		const { nx, ny } = this
		for (let j = 1; j < ny - 1; j++)
			for (let i = 1; i < nx - 1; i++) {
				const k = j * nx + i
				const x = clamp(i - u[k] * STEP, 0.5, nx - 1.5)
				const y = clamp(j - v[k] * STEP, 0.5, ny - 1.5)
				out[k] = this.sample(src, x, y) * keep
			}
	}

	sample(f, x, y) {
		const i = x | 0
		const j = y | 0
		const a = x - i
		const b = y - j
		const k = j * this.nx + i
		return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + this.nx] * (1 - a) + f[k + this.nx + 1] * a) * b
	}

	// Removes divergence so the flow is incompressible and curls into eddies.
	project() {
		const { nx, ny, u, v, p, div } = this
		for (let i = 0; i < nx; i++) v[i] = v[(ny - 1) * nx + i] = 0
		for (let j = 0; j < ny; j++) u[j * nx] = u[j * nx + nx - 1] = 0
		for (let j = 1; j < ny - 1; j++)
			for (let i = 1; i < nx - 1; i++) {
				const k = j * nx + i
				div[k] = -(u[k + 1] - u[k - 1] + v[k + nx] - v[k - nx]) / 2
			}
		for (let q = 0; q < 14; q++) {
			for (let j = 1; j < ny - 1; j++)
				for (let i = 1; i < nx - 1; i++) {
					const k = j * nx + i
					p[k] = (div[k] + p[k - 1] + p[k + 1] + p[k - nx] + p[k + nx]) / 4
				}
			for (let i = 0; i < nx; i++) {
				p[i] = p[nx + i]
				p[(ny - 1) * nx + i] = p[(ny - 2) * nx + i]
			}
			for (let j = 0; j < ny; j++) {
				p[j * nx] = p[j * nx + 1]
				p[j * nx + nx - 1] = p[j * nx + nx - 2]
			}
		}
		for (let j = 1; j < ny - 1; j++)
			for (let i = 1; i < nx - 1; i++) {
				const k = j * nx + i
				u[k] -= (p[k + 1] - p[k - 1]) / 2
				v[k] -= (p[k + nx] - p[k - nx]) / 2
			}
	}

	put(o, k, t, gloss, alpha) {
		const { deep, light, shine, image } = this
		t = clamp(t, 0, 1)
		gloss = clamp(gloss, 0, 1) * this.shineMask[k]
		for (let c = 0; c < 3; c++) {
			const base = deep[c] + (light[c] - deep[c]) * t
			image.data[o + c] = base + (shine[c] - base) * gloss
		}
		image.data[o + 3] = 255 * alpha
	}

	render() {
		const { nx, scale, h: boxH, level, height, dye } = this
		const W = this.canvas.width
		const H = this.canvas.height
		this.image.data.fill(0)
		const edge = new Float32Array(ROWS)
		const diffuse = new Float32Array(ROWS)
		const sparkle = new Float32Array(ROWS)
		for (let i = 0; i < W; i++) {
			const gx = clamp((i + 0.5) / scale / CELL + 0.5, 1, nx - 2.01)
			const i0 = gx | 0
			const a = gx - i0
			const at = z => height[z * nx + i0] * (1 - a) + height[z * nx + i0 + 1] * a
			for (let z = 0; z < ROWS; z++) edge[z] = (boxH - level - at(z) - (ROWS - 1 - z) * ROW_TILT) * scale
			const front = edge[ROWS - 1]

			for (let j = Math.max(0, Math.floor(front)); j < H; j++) {
				const k = j * W + i
				const y = (j + 0.5) / scale
				const gy = clamp(y / CELL + 0.5, 1, this.ny - 2.01)
				const d = this.sample(dye, gx, gy)
				const lx = this.sample(dye, Math.min(gx + 0.8, nx - 1.01), gy) - this.sample(dye, gx - 0.8, gy)
				const ly = this.sample(dye, gx, Math.min(gy + 0.8, this.ny - 1.01)) - this.sample(dye, gx, gy - 0.8)
				const lit = lx * 0.7 + ly * 1.1
				const under = (j - front) / scale
				const glow = Math.exp(-Math.max(under, 0) / 7) * 0.35
				const line = Math.exp(-((under - 0.8) ** 2) / 2.2)
				const t = 0.02 + d * 1.05 + lit * 1.5 + glow + line * 0.55 - (y / boxH) * 0.22 + this.rimBottom[k]
				this.put(k * 4, k, t, Math.max(0, lit - 0.12) * 1.5 + line * 0.45 + this.rimTop[k], 1)
			}

			for (let z = 0; z < ROWS; z++) {
				const row = z * nx
				const slope = c =>
					(height[row + Math.min(c + 1, nx - 1)] - height[row + Math.max(c - 1, 0)]) / (2 * CELL)
				const sx = slope(i0) * (1 - a) + slope(i0 + 1) * a
				const lo = Math.max(z - 1, 0)
				const hi = Math.min(z + 1, ROWS - 1)
				const sz = (at(hi) - at(lo)) / ((hi - lo) * CELL)
				const inv = 1 / Math.hypot(sx, sz, 1)
				diffuse[z] = (-sx * 1.5 - sz * 1.1 + 0.62) * inv
				sparkle[z] = Math.pow(clamp((-sx * 0.8 - sz * 0.6 + 0.8) * inv, 0, 1), 26)
			}

			let top = front
			for (let z = ROWS - 1; z > 0; z--) {
				const next = edge[z - 1]
				if (next >= top) continue
				const from = Math.max(0, Math.floor(next))
				const to = Math.min(H, Math.ceil(top))
				for (let j = from; j < to; j++) {
					const k = j * W + i
					if (this.image.data[k * 4 + 3] === 255) continue
					const f = clamp((edge[z] - j - 0.5) / (edge[z] - next), 0, 1)
					const lit = diffuse[z] * (1 - f) + diffuse[z - 1] * f
					const spark = sparkle[z] * (1 - f) + sparkle[z - 1] * f
					const alpha = z === 1 ? clamp(j + 1 - next, 0, 1) : 1
					this.put(k * 4, k, 0.15 + lit * 0.85, spark * 0.85, alpha)
				}
				top = next
			}
		}
		this.ctx.putImageData(this.image, 0, 0)
	}
}

export default function initLiquidFill() {
	const buttons = document.querySelectorAll('.pill:not(.pill--small)')
	if (!buttons.length) return

	const root = document.documentElement
	const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
	const allowed = () => root.dataset.motion === 'running' && !reduced.matches
	const fills = []

	for (const el of buttons) {
		const fill = new LiquidFill(el)
		fills.push(fill)
		let hovered = false
		let focused = false

		const local = event => {
			const box = el.getBoundingClientRect()
			return [event.clientX - box.left, event.clientY - box.top]
		}
		const release = () => {
			if (!hovered && !focused) fill.stop()
		}

		el.addEventListener('pointerenter', event => {
			hovered = true
			if (allowed()) fill.start(local(event)[0])
		})
		el.addEventListener('pointermove', event => {
			if (allowed()) fill.stir(...local(event), event.movementX, event.movementY)
		})
		el.addEventListener('pointerleave', () => {
			hovered = false
			release()
		})
		el.addEventListener('focus', () => {
			focused = el.matches(':focus-visible')
			if (focused && allowed()) fill.start()
		})
		el.addEventListener('blur', () => {
			focused = false
			release()
		})
	}

	function sync() {
		const on = allowed()
		for (const fill of fills) {
			fill.el.classList.toggle('pill--liquid', on)
			if (!on) fill.clear()
		}
	}

	sync()
	reduced.addEventListener('change', sync)
	new MutationObserver(sync).observe(root, { attributeFilter: ['data-motion'] })
}
