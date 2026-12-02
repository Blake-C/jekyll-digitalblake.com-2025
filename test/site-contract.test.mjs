/**
 * What the build must emit. htmlproofer checks that markup is well formed and
 * that links resolve, so none of these assertions overlap with it.
 *
 * Reads _site, so run a build first.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { load } from 'js-yaml'
import {
	ROOT,
	SITE_DIR,
	SITE_URL,
	NO_BREADCRUMB,
	pages,
	attr,
	tags,
	metaName,
	metaProperty,
	linkHrefs,
	imgTags,
	jsonLdBlocks,
	jsonLdTypes,
} from './lib/site.mjs'

const INDEXABLE = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
const NOINDEX = 'noindex, follow'
const CRITICAL_CSS = join(ROOT, '_includes/critical.min.css')
const FONT_MANIFEST_KEY = "site.data.asset_manifest['montserrat-variable-webfont-woff2']"

const isPost = url => /^\/\d{4}\/\d{2}\/\d{2}\/[^/]+\/$/.test(url)
const isCaseStudy = url => /^\/case-studies\/[^/]+\/$/.test(url)
const isGuide = url => /^\/guides\/[^/]+\/$/.test(url)
const isArchive = url => /^\/(category|tag|author)\//.test(url)
const isPaged = url => url.includes('/page/')

const frontMatter = file => {
	const match = readFileSync(file, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/)
	return match ? (load(match[1]) ?? {}) : null
}

const markdownIn = dir => readdirSync(join(ROOT, dir)).filter(name => name.endsWith('.md'))

const SITE_TITLE = load(readFileSync(join(ROOT, '_config.yml'), 'utf8')).title

/** Read from source, so adding a profile_schema page does not mean editing this
 *  file. */
const profileUrls = new Set(
	markdownIn('.')
		.map(name => {
			const data = frontMatter(join(ROOT, name))
			return data?.profile_schema ? data.permalink : null
		})
		.filter(Boolean),
)

/** Matches the `permalink: /:year/:month/:day/:title/` pattern in _config.yml. */
const postUrl = name => {
	const [, year, month, day, slug] = name.match(/^(\d{4})-(\d{2})-(\d{2})-(.+)\.md$/)
	return `/${year}/${month}/${day}/${slug}/`
}

const countSource = dir => markdownIn(dir).length

const decodeEntities = text =>
	text
		.replace(/&#39;/g, "'")
		.replace(/&quot;/g, '"')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&')

const all = pages()

test('the built site was found and has pages', () => {
	assert.ok(all.length > 50, `only ${all.length} pages in _site; is the build complete?`)
})

test('every source document produced a page', () => {
	assert.equal(all.filter(p => isPost(p.url)).length, countSource('_posts'), 'post count differs from _posts')
	assert.equal(
		all.filter(p => isCaseStudy(p.url)).length,
		countSource('_case_studies'),
		'case study count differs from _case_studies',
	)
})

test('every JSON-LD block is valid JSON', () => {
	for (const { url, html } of all) {
		for (const block of jsonLdBlocks(html)) {
			assert.doesNotThrow(() => JSON.parse(block), `${url}: JSON-LD does not parse`)
		}
	}
})

test('each page type emits its structured data', () => {
	const missing = []
	const expect = (page, type) => {
		if (!jsonLdTypes(page.html).includes(type)) missing.push(`${page.url} is missing ${type}`)
	}

	for (const page of all) {
		if (page.url === '/') expect(page, 'Person')
		else if (isPost(page.url)) expect(page, 'Article')
		else if (isCaseStudy(page.url)) expect(page, 'CreativeWork')
		else if (isGuide(page.url)) expect(page, 'CollectionPage')
		if (profileUrls.has(page.url)) expect(page, 'ProfilePage')
	}

	assert.deepEqual(missing, [], `structured data missing:\n  ${missing.join('\n  ')}`)
})

test('every page except home and 404 emits a breadcrumb', () => {
	for (const { url, html } of all) {
		if (NO_BREADCRUMB.has(url)) continue
		assert.ok(jsonLdTypes(html).includes('BreadcrumbList'), `${url}: no BreadcrumbList`)
	}
})

test('canonical is absolute, production, and matches the page', () => {
	for (const { url, html } of all) {
		const hrefs = linkHrefs(html, 'canonical')
		assert.equal(hrefs.length, 1, `${url}: expected one canonical, found ${hrefs.length}`)
		assert.equal(hrefs[0], `${SITE_URL}${url}`, `${url}: canonical points elsewhere`)
	}
})

test('og:url agrees with canonical', () => {
	for (const { url, html } of all) {
		assert.equal(metaProperty(html, 'og:url'), `${SITE_URL}${url}`, `${url}: og:url disagrees`)
	}
})

test('archives and paginated pages are noindex, everything else is indexable', () => {
	for (const { url, html } of all) {
		const robots = metaName(html, 'robots')
		const shouldHide = isArchive(url) || isPaged(url) || url === '/404.html'
		assert.equal(robots, shouldHide ? NOINDEX : INDEXABLE, `${url}: wrong robots directive`)
	}
})

test('every page has a title, a description, an og:image, and a CSP', () => {
	for (const { url, html } of all) {
		assert.match(html, /<title>[\s\S]*?\S[\s\S]*?<\/title>/, `${url}: empty or missing title`)
		assert.ok(metaName(html, 'description')?.trim(), `${url}: empty or missing description`)
		assert.ok(metaProperty(html, 'og:image')?.startsWith(SITE_URL), `${url}: og:image is not absolute`)

		const csp = tags(html, 'meta').find(tag => attr(tag, 'http-equiv') === 'Content-Security-Policy')
		assert.ok(csp, `${url}: no Content-Security-Policy meta`)
		assert.match(attr(csp, 'content'), /default-src 'self'/, `${url}: CSP lost its default-src`)
	}
})

test('the sitemap lists every indexable page and nothing else', () => {
	const sitemap = readFileSync(join(SITE_DIR, 'sitemap.xml'), 'utf8')
	const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].replace(SITE_URL, ''))
	const indexable = all.filter(({ html }) => metaName(html, 'robots') === INDEXABLE).map(p => p.url)

	assert.deepEqual(
		listed.filter((url, i) => listed.indexOf(url) !== i),
		[],
		'URLs listed in the sitemap more than once',
	)
	assert.deepEqual(
		indexable.filter(url => !listed.includes(url)),
		[],
		'indexable pages missing from the sitemap',
	)
	assert.deepEqual(
		listed.filter(url => !indexable.includes(url)),
		[],
		'sitemap URLs that are not indexable pages',
	)
})

test('og:image width and height match the image', () => {
	const dimensions = JSON.parse(readFileSync(join(ROOT, '_data/image_dimensions.json'), 'utf8'))
	const wrong = []
	for (const { url, html } of all) {
		const image = metaProperty(html, 'og:image')
		if (!image) continue
		const size = dimensions[decodeURIComponent(image.replace(SITE_URL, ''))]
		const width = metaProperty(html, 'og:image:width')
		const height = metaProperty(html, 'og:image:height')
		const expected = size ? [String(size.width), String(size.height)] : [null, null]
		if (width !== expected[0] || height !== expected[1]) {
			wrong.push(`${url}: says ${width}x${height}, ${image} is ${expected.join('x')}`)
		}
	}
	assert.deepEqual(wrong, [], `og:image sizes that do not match:\n  ${wrong.join('\n  ')}`)
})

test('the title and share titles use seo_title when a page sets one, and title otherwise', () => {
	const sources = [
		...markdownIn('_case_studies').map(name => ({
			data: frontMatter(join(ROOT, '_case_studies', name)),
			url: `/case-studies/${name.slice(0, -'.md'.length)}/`,
		})),
		...markdownIn('_posts').map(name => ({
			data: frontMatter(join(ROOT, '_posts', name)),
			url: postUrl(name),
		})),
		...markdownIn('.')
			.map(name => ({ data: frontMatter(join(ROOT, name)) }))
			.filter(({ data }) => data?.permalink)
			.map(({ data }) => ({ data, url: data.permalink })),
	]
	assert.ok(
		sources.some(({ data }) => data.seo_title),
		'no page sets seo_title, so this test checks nothing',
	)

	const wrong = []
	for (const { data, url } of sources) {
		const page = all.find(p => p.url === url)
		if (!page) continue
		const name = data.seo_title ?? data.title
		const expected = name ? `${name} - ${SITE_TITLE}` : SITE_TITLE
		const title = decodeEntities(page.html.match(/<title>([\s\S]*?)<\/title>/)[1].trim())
		for (const [label, actual] of [
			['title', title],
			['og:title', decodeEntities(metaProperty(page.html, 'og:title') ?? '')],
			['twitter:title', decodeEntities(metaName(page.html, 'twitter:title') ?? '')],
		]) {
			if (actual !== expected) wrong.push(`${url}: ${label} is "${actual}", expected "${expected}"`)
		}
	}
	assert.deepEqual(wrong, [], `wrong titles:\n  ${wrong.join('\n  ')}`)
})

test('every post in a guide is linked from another post in Related Posts', () => {
	const linked = new Set()
	for (const { url, html } of all) {
		if (!isPost(url)) continue
		const section = html.match(/<section class="keep-reading"[\s\S]*?<\/section>/)?.[0] ?? ''
		for (const [, href] of section.matchAll(/href="([^"]+)"/g)) linked.add(href)
	}

	const byGuide = new Map()
	for (const name of markdownIn('_posts')) {
		const { pillar } = frontMatter(join(ROOT, '_posts', name))
		if (pillar) byGuide.set(pillar, [...(byGuide.get(pillar) ?? []), postUrl(name)])
	}

	const unlinked = [...byGuide.values()]
		.filter(urls => urls.length > 1)
		.flat()
		.filter(url => !linked.has(url))
	assert.deepEqual(unlinked, [], `guide posts no other post links to:\n  ${unlinked.join('\n  ')}`)
})

test('every image carries dimensions and alt text', () => {
	const bad = []
	for (const { url, html } of all) {
		for (const tag of imgTags(html)) {
			const src = attr(tag, 'src') ?? '(no src)'
			for (const name of ['width', 'height', 'alt']) {
				if (attr(tag, name) === null) bad.push(`${url}: ${src} has no ${name}`)
			}
		}
	}
	assert.deepEqual(bad, [], `images missing attributes:\n  ${bad.join('\n  ')}`)
})

test('every referenced asset exists in the build', () => {
	const missing = new Set()
	for (const { html } of all) {
		for (const element of ['link', 'script', 'img', 'source']) {
			for (const tag of tags(html, element)) {
				for (const name of ['href', 'src']) {
					const value = attr(tag, name)
					if (!value?.startsWith('/assets/')) continue
					// Decoded, since a browser reads %20 in a URL as the space in the file name.
					const path = decodeURIComponent(value.replace(/^\//, '').split('?')[0])
					if (!existsSync(join(SITE_DIR, path))) missing.add(value)
				}
			}
		}
	}
	assert.deepEqual([...missing], [], `assets referenced but not built:\n  ${[...missing].join('\n  ')}`)
})

test('the inlined critical CSS resolves its font through the asset manifest', () => {
	const css = readFileSync(CRITICAL_CSS, 'utf8')
	assert.ok(css.includes(FONT_MANIFEST_KEY), 'critical CSS lost its manifest lookup for the font')
	assert.doesNotMatch(
		css,
		/url\(\s*["']?\/assets\/fonts\//,
		'critical CSS references a font by literal path, so a rebuilt subset keeps the stale URL',
	)
})
