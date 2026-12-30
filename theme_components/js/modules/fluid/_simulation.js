/** Runs a simulation in fixed steps on each frame until it has settled. */

export const STEP = 1 / 60

// Every frame is drawn from an array in memory. Without this setting Safari's
// engine copies each one to the graphics card, which stalled the first frames.
export const CPU_CANVAS = { willReadFrequently: true }

export const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

export default class Simulation {
	// `catchUp` is the most seconds simulated in one frame. A high value keeps the
	// motion at full speed through slow frames, and a low one keeps frames short.
	constructor(settleSeconds, catchUp = 0.25) {
		this.settleSeconds = settleSeconds
		this.catchUp = catchUp
		this.running = false
		this.idle = 0
	}

	wake() {
		this.idle = 0
		if (this.running) return
		this.running = true
		this.last = performance.now()
		this.debt = 0
		this.request = requestAnimationFrame(t => this.frame(t))
	}

	halt() {
		this.running = false
		cancelAnimationFrame(this.request)
	}

	frame(now) {
		this.debt = Math.min(this.debt + (now - this.last) / 1000, this.catchUp)
		this.last = now
		while (this.debt >= STEP) {
			this.step()
			this.debt -= STEP
		}
		this.render()
		this.running = this.idle < this.settleSeconds
		if (this.running) this.request = requestAnimationFrame(t => this.frame(t))
	}
}
