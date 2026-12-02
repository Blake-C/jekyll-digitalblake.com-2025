#!/usr/bin/env node
/**
 * Writes a 640px-wide WebP beside each post's card image, named
 * `<image>-640.webp`. The card image is the post's `thumbnail`, or its `image`
 * when it has none. Post tiles, feature cards, and the latest post load this
 * copy, and the original is used through srcset on high-density screens and
 * where the slot is wider than 640px. _includes/post-image.html builds the
 * paths the same way.
 *
 * A thumbnail that already exists is left alone, so re-running this on
 * unchanged posts writes nothing. Delete the -640 file to regenerate it.
 * The outputs are committed, because CI runs no image build steps.
 */
import { execFileSync } from 'child_process'
import { existsSync, readdirSync, readFileSync } from 'fs'
import { join, dirname, extname } from 'path'
import { fileURLToPath } from 'url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const POSTS = join(ROOT, '_posts')
const WIDTH = 640
const QUALITY = '82'
const RASTER = ['.webp', '.jpg', '.jpeg', '.png']

export function smallPath(source) {
	return source.slice(0, -extname(source).length) + `-${WIDTH}.webp`
}

function frontMatterValue(text, key) {
	const match = text.match(new RegExp(`^${key}:\\s*['"]?(.+?)['"]?\\s*$`, 'm'))
	return match ? match[1] : null
}

export function cardImages() {
	return readdirSync(POSTS)
		.filter(file => file.endsWith('.md'))
		.map(file => {
			const text = readFileSync(join(POSTS, file), 'utf8').split(/^---\s*$/m)[1] ?? ''
			return frontMatterValue(text, 'thumbnail') ?? frontMatterValue(text, 'image')
		})
		.filter(source => source && RASTER.includes(extname(source).toLowerCase()))
}

function main() {
	let written = 0
	for (const source of new Set(cardImages())) {
		const input = join(ROOT, source)
		const output = join(ROOT, smallPath(source))
		if (existsSync(output)) continue
		execFileSync('magick', [input, '-resize', `${WIDTH}x>`, '-strip', '-quality', QUALITY, output])
		console.log(`  ${smallPath(source)}`)
		written++
	}
	console.log(`Post thumbnails: ${written} written`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
