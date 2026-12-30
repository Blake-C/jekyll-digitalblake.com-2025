/**
 * A 2D incompressible flow that carries a dye, solved with the method in Jos
 * Stam's "Stable Fluids". Velocities are in grid cells per second.
 */
import { STEP, clamp } from './_simulation.js'

export const RESTING_DYE = 0.4

export default class Flow {
	constructor(nx, ny, { keep = 0.988, relax = 0.005 } = {}) {
		Object.assign(this, { nx, ny, keep, relax })
		for (const k of ['u', 'v', 'dye', 'tmpA', 'tmpB', 'p', 'div', 'curl']) this[k] = new Float32Array(nx * ny)
		this.dye.fill(RESTING_DYE)
	}

	stir(gx, gy, dx, dy, { spread = 7, dye: amount = 0.25 } = {}) {
		const { nx, ny, u, v, dye } = this
		for (let j = 1; j < ny - 1; j++)
			for (let i = 1; i < nx - 1; i++) {
				const f = Math.exp(-((i - gx) ** 2 + (j - gy) ** 2) / spread)
				if (f < 0.01) continue
				const k = j * nx + i
				u[k] += dx * f
				v[k] += dy * f
				dye[k] += (1 - dye[k]) * f * amount
			}
	}

	step() {
		const { nx, ny, u, v, dye, curl } = this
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
		this.advect(u, this.tmpA, this.tmpA, this.tmpB, this.keep)
		this.advect(v, this.tmpB, this.tmpA, this.tmpB, this.keep)
		this.project()
		this.tmpA.set(dye)
		this.advect(dye, this.tmpA, u, v, 1)
		for (let k = 0; k < dye.length; k++) dye[k] += (RESTING_DYE - dye[k]) * this.relax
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
}
