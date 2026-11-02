#!/usr/bin/env node
/**
 * Writes the two star tiles that .scene repeats behind the night sky.
 *
 * The tiles are different sizes and both sizes are prime, so where one tile
 * repeats the other is at a different offset, and the pattern does not visibly
 * repeat until 641 x 967 px. Star sizes and opacities are the five sizes and
 * four opacities used in the 2027 Sketch mockup, which picks them
 * independently of each other.
 *
 * The random generator is seeded, so re-running this on an unchanged script
 * writes the same bytes. Changing SEED, a tile size, or a count moves every
 * star.
 */
import { mkdirSync, writeFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(ROOT, 'assets/images/2027')

const SEED = 2027

// The two tiles together give the mockup's density of about 200 stars per
// 1440 x 2945 px, so each tile carries half of it.
const TILES = [
	{ file: 'stars-a.svg', size: 641, count: 10 },
	{ file: 'stars-b.svg', size: 967, count: 22 },
]

const DIAMETERS = [1.6, 2, 2.4, 3, 4.4]
const OPACITIES = [0.3, 0.45, 0.6, 0.85]

// Keeps every star whole, since a star cut by the tile edge shows as half a
// dot at the seam.
const EDGE_MARGIN = 3

// mulberry32: a small seedable generator. Math.random cannot be seeded.
function createRandom(seed) {
	let state = seed >>> 0

	return () => {
		state = (state + 0x6d2b79f5) >>> 0
		let t = state
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

const pick = (random, list) => list[Math.floor(random() * list.length)]
const round = value => Number(value.toFixed(1))

function buildTile(random, { size, count }) {
	const groups = new Map(OPACITIES.map(opacity => [opacity, []]))
	const span = size - EDGE_MARGIN * 2

	for (let i = 0; i < count; i++) {
		const cx = round(EDGE_MARGIN + random() * span)
		const cy = round(EDGE_MARGIN + random() * span)
		const r = pick(random, DIAMETERS) / 2
		groups.get(pick(random, OPACITIES)).push(`<circle cx="${cx}" cy="${cy}" r="${r}"/>`)
	}

	const body = [...groups]
		.filter(([, circles]) => circles.length > 0)
		.map(([opacity, circles]) => `<g fill-opacity="${opacity}">${circles.join('')}</g>`)
		.join('')

	return (
		`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
		`<g fill="#fff">${body}</g></svg>\n`
	)
}

const random = createRandom(SEED)
mkdirSync(OUT_DIR, { recursive: true })

for (const tile of TILES) {
	writeFileSync(join(OUT_DIR, tile.file), buildTile(random, tile))
	console.log(`wrote assets/images/2027/${tile.file}`)
}
