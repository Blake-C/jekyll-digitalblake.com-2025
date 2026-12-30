# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Writing

Load the `plain-prose` skill before drafting or editing any post, case study, or page copy. It holds the rules and the correction examples.

No published post is a style model. Do not read an existing article to match its voice. The two 2026-07-27 Sanity articles were corrected by hand and come close, but tells survived in both, and everything published before them predates those corrections. Use `~/.claude/skills/plain-prose/references/examples.md` instead.

The `prose-lint` hook runs on every markdown write and blocks on the mechanical tells. It cannot see metaphor or clever closers, so it is a backstop and not the check.

### Starting a new post

A new post starts from the `article-interview` skill, which interviews Blake with a question file he dictates into and then builds the article from that transcript, so the claims and the structure are his. Do not draft a post straight from a repo's git log and docs.

Its working files go in `_drafts/<slug>/`: `sources.md` for the facts read out of the repo, `interview.md` for the questions and his dictated answers, and `draft.md` for the article before it moves to `_posts/`. That directory is gitignored, and it is excluded in `_config.yml` so a `--drafts` run does not read the files as posts. `prose-lint` skips `_drafts/` too, since raw dictation is source material and not prose being edited.

### Corrections to published articles

A substantive factual error in a published article gets a dated correction note listing what was wrong. Bump `modified_date` so the update surfaces in the visible label, in `article:modified_time`, and in the JSON-LD `dateModified`.

A prose-only cleanup gets no note and no date bump.

The dividing line is whether a reader who saw the earlier version would act differently.

Tooling that has changed since publication is not an error. Keep the dated account, add a short dated note saying what changed, and do not rewrite the section to match current behavior. See rule 29 in the `plain-prose` skill.

## Runtime isolation

All Node and Ruby commands run inside Docker. The container image bundles Node 24.22.3, Ruby 3.4.13, pnpm, ImageMagick, fonttools (`pyftsubset`, for font subsetting), and git. The project directory is bind-mounted into the container so your editor and git remain on the host.

## Commands

```bash
# Build the Docker image (first time, or after Dockerfile changes)
docker compose build

# Install dependencies (first time / after Gemfile or package.json changes)
docker compose run --rm app pnpm install
docker compose run --rm app bundle install

# Start dev server with live reload at http://localhost:4005
docker compose up

# Production build (images → thumbnails → fonts → styles → scripts → hash assets → jekyll build)
docker compose run --rm app pnpm run build

# Individual build steps
docker compose run --rm app pnpm run build:images      # Optimize JPG/PNG and generate WebP variants
docker compose run --rm app pnpm run build:post-thumbnails   # Write a 640px WebP beside each post's card image (<image>-640.webp)
docker compose run --rm app pnpm run build:image-dimensions  # Measure image sizes → _data/image_dimensions.json (for width/height injection)
docker compose run --rm app pnpm run cache:thumbnails  # Cache YouTube thumbnails locally as WebP
docker compose run --rm app pnpm run build:fonts       # Subset Montserrat variable TTF → WOFF2 (--emit to write)
docker compose run --rm app pnpm run build:starfield   # Write the two star tiles → assets/images/2027/stars-*.svg
docker compose run --rm app pnpm run build:styles      # Compile SCSS to assets/css/ and _includes/ (critical CSS)
docker compose run --rm app pnpm run build:scripts     # Bundle JS via esbuild to assets/js/

# Search Console (on-demand, local only — needs a service-account key, see below)
docker compose run --rm app pnpm run sync:search-console   # Pull GSC data → tmp/search-console/report.{json,md}

# Code quality
docker compose run --rm app pnpm run lint           # ESLint + stylelint
docker compose run --rm app pnpm run lint:fix       # Auto-fix JS and SCSS issues
docker compose run --rm app pnpm run format         # Prettier (all files)

# HTML validation (run after jekyll build)
docker compose run --rm app pnpm run check:html    # what CI runs: internal links only
docker compose run --rm app pnpm run check:links   # adds external links, minus known bot-blockers

# Tests
docker compose run --rm app pnpm run test:content  # front matter only, no build needed
docker compose run --rm app pnpm test              # all node:test suites; needs a prior build
docker compose run --rm playwright                 # browser tests (Chromium), own compose service
docker compose run --rm playwright npm run test:e2e:all      # Chromium, Firefox and WebKit
docker compose run --rm playwright npm run test:lighthouse   # performance budgets, local only
```

### Testing

Two layers. `node:test` asserts what the build emits and that the build scripts are deterministic; Playwright asserts what a browser does with that output. The suite table, the coverage gaps, and the CI split are in the `## Testing` section of `README.md`; do not duplicate them here.

Things that are easy to get wrong:

- **The Playwright image tag must equal the `@playwright/test` version.** It runs in its own compose service because Playwright's browser builds are glibc-only and the app image is Alpine, which it does not support.
- **Never run `pnpm` on the host.** `node_modules` is bind-mounted and shared, and pnpm recreates it for whichever platform invoked it, swapping the esbuild binary and breaking the other side until the next install. Every Node command goes through Docker.
- **Critical CSS must import layout partials in the same order as `global-styles.scss`.** Both emit the same selectors at equal specificity, so source order decides the cascade, and a mismatch makes the page resolve one way at first paint and another once the deferred stylesheet lands. `test/content.test.mjs` enforces it; `test/e2e/first-paint.spec.mjs` catches the symptom.
- **Lighthouse budgets run against `_site`, never the live site.** Cloudflare injects a challenge script that uses a deprecated API, which costs the deployed site its Best Practices score. No commit here can change that, so gating on it would be permanently red. Thresholds are in `test/lighthouse/budgets.json`; re-measure over three runs before tightening one.
- **UI Mode and the Trace Viewer serve over HTTP** from the Playwright service on ports 24211 and 24212, so they need no display. `codegen`, `--headed`, and `--debug` need a browser window and cannot run there. README has the commands.
- **`test:ci` is not `test`.** `test/build-determinism.test.mjs` shells out to `build:fonts` and `build:images`, which CI does not run and has no tooling for, so CI runs the narrower script and determinism stays local.
- **Adding a page type means adding an assertion.** A new branch in `_includes/head.html` needs a matching case in `test/site-contract.test.mjs`. The suite exists because a branch there tested `page.layout == 'website-case-study'` while the layout was `case-study`, so every case study shipped without its `CreativeWork` block. It rendered fine and `htmlproofer` passed.

`check:html` matches `.github/workflows/deploy.yml` exactly, so a pass here means CI passes. `check:links` also hits the network. Its `--ignore-urls` list covers hosts that refuse automated requests (LinkedIn answers 999, CodePen/npm/claude.ai/linoxide/Businesswire/Server Fault answer 403, and Search Engine Land and leginfo.legislature.ca.gov answer 403 with a Cloudflare bot challenge) plus `youtube-nocookie.com`, which appears only as a `preconnect` resource hint in `_includes/head.html` and is not a navigable URL. Those links are fine in a browser; without the list they bury real failures under several hundred false ones.

The list also skips `https://digitalblake.com` itself. Those URLs only ever appear in generated `canonical`/`og:url` tags, never in post bodies, so fetching them tests whether a page is deployed yet rather than whether the build is correct: every unmerged post 404s by definition. Internal links are already covered by `check:html`, which walks them as relative paths.

Both checks should report zero. Anything either one reports is worth reading.

## Architecture

This is a **Jekyll 4.4.1** blog/portfolio deployed to GitHub Pages. The asset pipeline runs outside Jekyll: SCSS → esbuild → hash-assets → then Jekyll builds.

### Config files

Two Jekyll configs are used:

- `_config.yml` — production (baseurl: `""`, `url: https://digitalblake.com`; served from a custom domain via the `CNAME` file)
- `_config.dev.yml` — development override (`url: http://localhost:4005`, port 4005); merged automatically by `pnpm run dev`

The dev server builds to `_site_dev`, not `_site`. It rebuilds on every file change, and `jekyll serve --host 0.0.0.0` overrides `url`, so when the two shared a directory a running dev server would overwrite a production build seconds after it finished and leave `http://0.0.0.0:4005` in the canonical, `og:url`, and feed tags. Keeping the destinations separate means `htmlproofer ./_site` always reads production output. `_site_dev/` is listed in both `.gitignore` and the `exclude:` list in `_config.yml`; the exclude is required, since Jekyll only auto-excludes its own destination and would otherwise copy the whole dev site into `_site`.

### Asset pipeline

1. **SCSS** (`theme_components/sass/`) compiles three entry points:
    - `global-styles.scss` → `assets/css/global-styles.min.css`
    - `critical-styles.scss` → `_includes/critical.min.css` (inlined in `<head>`)
    - `prism-styles.scss` → `assets/css/prism.min.css`

    `build:styles` then runs `script/build-css.mjs`, which applies autoprefixer to all three in place, and `script/rewrite-critical-urls.mjs`. This replaced `postcss-cli` in August 2026: that package brought 28 dependencies nothing else needed, for config discovery, globbing, and watching that this project never used. `postcss` and `autoprefixer` are direct dependencies, so the script adds nothing. It processes with `map: { inline: false }` so the external `.map` files sass writes are chained rather than dropped — a mistake there fails silently, since the CSS still builds and only the maps stop resolving.

    **SCSS conventions.** Components are BEM, nested: a block opens one rule and its elements and modifiers hang off it as `&__element` / `&--modifier`, so a selector is never spelled out twice. Declarations are alphabetical, enforced by `order/properties-alphabetical-order` in `.stylelintrc.json` and auto-fixed by `lint:fix`. Sizes are written as `fn.rem-calc(<px from the mockup>)`, which converts against 16px, and `$global-font-size` on `<html>` (93.75%, so 1rem is 15px) scales every one of them, type and spacing alike. Borders and outlines are written in px and do not scale. Breakpoints are in em inside media queries, which do not follow the root size, so changing `$global-font-size` scales the page without moving a breakpoint. Do not hand-write a vendor prefix. autoprefixer emits them, and it removes a hand-written one that sits directly above the property it prefixes, because it reads that as its own output.

    The helper partials are split by what they hold, and each file imports only the ones it uses:

    | Partial                     | Holds                                                                | Alias   |
    | --------------------------- | -------------------------------------------------------------------- | ------- |
    | `helpers/_variables.scss`   | colors, fonts, globals, 2027 design tokens, `$type-scale`            | `v`     |
    | `helpers/_functions.scss`   | `rem-calc()`, `strip-unit()`, `$root-font-size`                      | `fn`    |
    | `helpers/_breakpoints.scss` | `$breakpoints`, `breakpoint()`, `$nav-breakpoint` and its mixin pair | `bp`    |
    | `helpers/_mixins.scss`      | `element-invisible`, `type()`, `content-frame`                       | `mx`    |
    | `helpers/_cards.scss`       | `clickable()`                                                        | `cards` |

    The 2027 redesign tokens sit in their own section at the bottom of `_variables.scss`, named by the job each one does. The older variables above them stay until every template is rebuilt. `mx.type(<role>)` applies one entry from `$type-scale`, which gives each role a mobile and a desktop size that switches at `medium`, since the tablet mockup uses the desktop sizes. `$day-violet-bright` measures 3.1:1 at the bottom of the sky gradient, so it is used for large text only, and small eyebrows on the sky use `$day-violet`.

    `breakpoint()` takes `medium`, `medium only`, or `large down`, and **errors on any other modifier**. It used to fall through to the min-width branch instead, so `large down` compiled to `min-width: 64em` and applied to the exact widths it excludes.

    The ≤900px hamburger cutoff is `$nav-breakpoint`, used through `bp.nav-collapsed` / `bp.nav-expanded`. It is deliberately not a key in `$breakpoints`: a key between `medium` and `large` would change what `medium only` resolves to. `.nav-hamburger` lives in `layout/_menu.scss`, not `layout/_nav-modal.scss`, because only `_menu.scss` is in `critical-styles.scss`. Styled from the modal's partial, the button paints unstyled until the deferred stylesheet lands.

2. **esbuild** (`script/build-scripts.mjs`) bundles three entry points from `theme_components/js/` → `assets/js/`: the main script, Prism, and the fluid simulations, which are an ES module loaded on demand
3. **`script/hash-assets.mjs`** fingerprints compiled CSS/JS and the shipped WOFF2 fonts with SHA256 hashes and writes `_data/asset_manifest.json` (gitignored); templates reference hashed filenames via this manifest. The inlined `@font-face` src is rewritten to a manifest lookup by `script/rewrite-critical-urls.mjs`, so a rebuilt font subset always gets a new (cache-busting) URL

`hash-assets.mjs --dev` writes unhashed filenames to the same manifest, and `pnpm run dev` runs it at startup. Running `pnpm run build` in a second terminal while the dev server is up overwrites that manifest with hashed names. Jekyll watches `_data/`, so it rebuilds every page pointing at the hashed copy, while the watchers only ever write the unhashed file. The served stylesheet then freezes at whatever that build produced, which reads as "live reload is broken" because the reload fires and nothing changes.

Both watchers now re-run `hash-assets.mjs --dev` after each rebuild (`script/watch-styles.mjs`, and an `onEnd` plugin in `script/build-scripts.mjs`), so one edit undoes the damage. `watch:styles` runs the same autoprefixer and critical-CSS URL rewrite that production does. It did not before, so dev CSS shipped unprefixed and the inlined critical CSS lost its font lookup on the first rebuild.

`script/watch-styles.mjs` replaces `sass --watch` and is written for save-to-reload latency, which was about 2.5s and is now about 1.6s:

- **It writes nothing that has not changed.** Sass recompiles all three entry points every run, so editing a partial only `global-styles.scss` uses still rewrote `_includes/critical.min.css` and `_data/asset_manifest.json` with identical bytes. Jekyll invalidates every page on a write to `_includes/` or `_data/`, and the writes arrived in two bursts, so one save cost two full site regenerations.
- **It runs in one process against a warm sass compiler** (`initAsyncCompiler`) with autoprefixer applied in memory via `script/lib/styles.mjs`. Shelling out cost more in Node startup and postcss import than the compile.
- **Its output is byte-identical to `build:styles`**, maps included. The sass CLI appends the `sourceMappingURL` annotation to the file it writes and the JS API does not, so the watcher adds it before postcss runs. Changing that will silently desync dev from production.

Do not stage build output inside the repo. Listing a directory under `exclude:` stops Jekyll building it but the watcher still fires on writes there, which is the regeneration this script exists to avoid.

What remains is Jekyll's own full-site regeneration, roughly 1.1s for 194 files, on any change. `--incremental` would cut it and is left off deliberately, since its known staleness would look exactly like the frozen-stylesheet bug above.

### LiveReload message coalescing

`_plugins/livereload_coalesce.rb` exists because leaving `--incremental` off makes Jekyll's `--livereload` unusable. `Regenerator#regenerate?` returns true for every file when incremental is off, so the `post_render` hook in `jekyll/commands/serve.rb` collects all 457 site files and `LiveReloadReactor#reload` sends a separate WebSocket message for each one. The server sets `liveCSS` and not `liveImg`, so only the four `.css` paths take the stylesheet branch in `livereload.js` and the other 453 fall through to `document.location.reload()`. Neither side debounces. Measured against the running server, one save produced 457 messages and froze the browser tab for several seconds.

The plugin records each file's rendered output on every build and replaces `reload` with one that sends only what changed since the last build. A changed stylesheet swaps in place with no page reload, anything else collapses to a single reload of `/`, and a build that changes no output sends nothing. Measured after the change: 1, 1, and 0 messages for those three cases.

Two things about it are easy to trip over.

- It ignores `.xml`, `.json`, `.txt`, and `.map` URLs. `feed.xml` renders `{{ site.time }}`, which is the build time, so without that filter the feed always looks changed, every save forces a full reload, and the stylesheet never swaps in place.
- Jekyll requires `_plugins/*.rb` from `Site#setup`, which runs once in `Site#initialize`, and `serve --watch` reuses that one Site across rebuilds. Editing the plugin does nothing until the dev server is restarted.

The patch is applied from a hook rather than at load time, because `jekyll serve` runs `Build.process` before `Serve.process` and the reactor class does not exist yet when Jekyll requires the file. Recording is gated on the same check, so a production build and CI walk none of it. The cost is that the first rebuild after the server starts has no baseline and sends five messages that one time.

esbuild replaced webpack in August 2026. The webpack cluster (`webpack`, `webpack-cli`, `terser-webpack-plugin`) accounted for 79 lockfile entries that nothing else needed, and it was the main source of the high-severity audit failures that kept blocking the deploy. The job it was doing is two entry points, no loaders, no code splitting, no dev server. `build-scripts.mjs` reproduces the old output contract exactly: same two filenames, IIFE, minified, `console` calls dropped, no source maps or legal comments.

esbuild does not read `browserslist`, so the `target` is set by hand in that script. If the query in `package.json` changes, re-check the oldest browser it resolves to before moving it.

### Page scene (2027 redesign)

`_layouts/base.html` wraps every page in `.scene`, which holds the header, the page, and the footer. The page is two blocks. `.sky` comes from `_includes/sky.html` and holds the decor (sun, clouds, translucent hero hills), the page's hero, and the mountains. `.night` holds the page content on the navy gradient and the starfield. The header comes first in the markup so it stays outside `<main>`, and `.sky` has a negative top margin equal to the header's fixed height (`$header-height`), so the sky and its decor still start at the top of the window behind it. The footer follows `<main>` and draws its own night background in the color the night gradient ends on.

A layout puts its hero in the sky by naming it in its own front matter, for example `hero: article`, and a page can set `hero` itself, as `index.md` does with `hero: home`. `sky.html` maps each name to an include under `_includes/hero/` with a `case`. Jekyll merges a layout's front matter into the `layout` variable that `base.html` reads, so the hero is rendered there without the layout opening or closing any wrapper. The names are listed in a `case` because Prettier's Liquid plugin rewrites `{% include {{ layout.hero }} %}` into `{% include layout.hero %}`, which Jekyll reads as a literal file name, and Liquid 4 has no inline comment to stop it.

When a page has a hero, `base.html` renders `<main id="content">` around `.sky` and `.night`, so the hero's `<h1>` is inside it. The old layouts have no hero and render their own `<main>`, so `base.html` uses a `<div>` for them instead of nesting a second one. A layout being rebuilt drops its own `<main>` when it gains a hero.

The clouds drift and the orbs bob (`layout/_motion.scss`). Every animation is scoped to `[data-motion]` on `<html>`, which only the inline script in `_includes/head.html` sets, so nothing moves without JavaScript. The footer's "Pause animations" button (`_motion-toggle.js`) switches the attribute between `running` and `paused` and saves the choice in `localStorage`, and the head script applies it before first paint. WCAG 2.2.2 requires that pause control for motion that runs longer than five seconds, so do not add a decorative animation outside `[data-motion]` without also covering it with the paused rule. Under `prefers-reduced-motion: reduce` nothing animates and the button is hidden. `test/e2e/motion.spec.mjs` checks all three cases.

On hover or keyboard focus, `_liquid-fill.js` fills every `.pill` without `pill--small` with simulated liquid, drawn on a canvas behind the label. The script adds `pill--liquid` to those buttons only while `data-motion` is `running` and reduced motion is off, and the simulation stops once the liquid settles. Small buttons, and large ones without that class, change their fill color on hover through `helpers/_buttons.scss`. The liquid's colors are the `$liquid-*` lists in `_variables.scss`, and `test/e2e/liquid-fill.spec.mjs` fails if a label drops below 4.5:1 on the deepest or lightest one.

The home page orbs hold liquid too. `_liquid-orb.js` draws each one on a canvas between the ball and its highlight. An orb swirls when it scrolls into view and when the pointer moves over it, and stops 6 seconds after the last touch. Pausing the animations removes the canvas and leaves the plain orb. `depthAt()` repeats the radial gradient in `layout/_orb.scss`, so a change to that gradient has to be made in both. `test/e2e/liquid-orbs.spec.mjs` covers it.

The simulations are in `theme_components/js/modules/fluid/` and build to `fluid.min.js`, an ES module that `_fluid.js` loads with `import()` the first time a page needs it. The main script tag carries its URL in `data-fluid-src`, because the hashed filename is only known to the templates. Import anything under `fluid/` from the main bundle and it ships on every page load again.

The two hero hills rise in the first time each top-level page (at most one path segment, such as `/` or `/case-studies/`) is opened in a browser session, and never on inner pages. The head script sets `data-intro` when motion is running and `sessionStorage` has no `intro:<path>` key for the page yet, and the animation in `layout/_scene.scss` runs only under `[data-motion='running'][data-intro]`. It sits in critical CSS, unlike the rest of the motion, because hills that painted in place and then started animating once the deferred stylesheet arrived would jump. The two hills are separate images on `.sky__hills::before` and `::after` so the back one can start first.

The home page draws its sun and large cloud around the headshot (`.portrait` in `_includes/hero/home.html`) so they stay centered on it, and `sky--home` moves the rest of the decor to fit the taller hero.

The decor is placed against a centered content-width frame (`.sky__frame`), so it stays beside the content at any zoom level. The hills are SVGs with a mirrored copy on their right half, drawn at twice the box width up to 1440px and at 2880px beyond that, repeating sideways so wide screens see more hills instead of stretched ones. `.scene` uses `overflow-x: clip` rather than `hidden`, since `hidden` makes it a scroll container and breaks `position: sticky` inside it.

`layout/_scene.scss` is in both stylesheets and holds every size and color, plus the hero hills and cloud as inline data URIs so they paint with the page. `layout/_scene-images.scss` is in the external stylesheet only and holds the `url()` references to the star tiles, mountains, and footer hills. Critical CSS is inlined into pages at every URL depth, so a relative `url()` in it would point at the wrong path.

The header sits in normal flow on the sky and does not stick, since its dark text would land on the night background once the page scrolled. The reading progress bar on posts and case studies is its own element fixed to the top of the window. A `nav_pages` entry in `_config.yml` with `button: true` renders as the outlined pill in the desktop header; Resume is the only one. An entry's `menu_title` replaces its `title` in the hamburger menu, which has room for "Recommendations" and "Coding Projects" where the header shows "References" and "Projects". The header labels fit on one line at 901px, the narrowest width that shows them, so check any longer label at that width. The rounded buttons from the mockup are the `.pill` block in `helpers/_buttons.scss`, with `--dark` and `--outline-dark` for the sky and `--light` and `--outline-light` for the night. Each one is a fill color with a translucent white gradient over it (`$glaze-*` in `_variables.scss`), which gives it a milky look. The Resume button in the desktop header does not use `.pill`. Its styles are under `.nav-menu__item--button` in `layout/_menu.scss` and repeat `--outline-dark`, or `--dark` on the Resume page, so any change to the button styles has to be made there too. `mx.content-frame` is the centered 70rem column (1050px at the current root size), and its gutter grows to clear a phone's notch in landscape, since the viewport meta sets `viewport-fit=cover`.

`script/build-starfield.mjs` writes the two star tiles from a seeded generator, so it is deterministic like `build:fonts`. The tiles are 641 and 967 px, both prime, so the two layers do not line up and the pattern does not visibly repeat.

The post, case study, and content page layouts set `reading: true` in their front matter, which gives the night block `night--reading`. On those pages each star tile is its own pseudo-element with its own mask, which dims the 641 px tile to half and removes the 967 px tile behind the main column of `.article-layout`, so a star does not land between letters, where it reads as a period. A content page with `wide: true` also gets `night--reading-wide`, which widens the masked column to the full content width. The mask's column edges in `layout/_scene-images.scss` repeat the widths in `layout/_article-layout.scss`, so a change to the `.article-layout` columns has to be made in both files.

### Articles listing

`/articles/` uses `_layouts/articles.html`, and the category and tag pages built by jekyll-paginate-v2's autopages use `_layouts/archive.html`. Both render the same `_includes/post-listing.html` grid and `_includes/pager.html`. Page 1 of `/articles/` shows the newest post as a large card in the sky, so `articles/index.html` sets `offset: 1` in its own `pagination:` front matter and the grid starts at the second post; the category and tag pages keep 0 and list every post. The intro paragraph is the `intro` front matter field on that page rather than its body, since the hero is rendered from `base.html` and only sees the page's unrendered content. Its links are root-relative because `baseurl` is empty.

Every pager link is a real `href` ending in `#all-posts`, so without JavaScript a page number loads the next static page and lands on the grid. `_pager.js` catches a plain left click, fetches that page, swaps in its `#all-posts` section, calls `pushState`, moves focus to the heading, and announces "Page 2 of 7" through a live region; `popstate` swaps the previous page back. Google crawls the links and ignores the fragment, so neither layer changes what it indexes. `test/e2e/pager.spec.mjs` covers both paths. Autopages pass a category or tag slug, so `_includes/archive-name.html` looks up the name as written in the posts.

The category filter sits under the "All Posts" heading inside `#all-posts`, so the pager swaps it with the grid and the page count next to the heading always matches the page shown. From the medium breakpoint it is a row of chips, and on phones the same links render inside a `<details>` styled like a select, which `_category-menu.js` closes on Escape or a click outside it, and whose links the arrow keys, Home, and End move between, as in a select. The phone dropdown uses links because a `<select>` that loaded a page when its option changed would fail [WCAG 3.2.2](https://www.w3.org/WAI/WCAG21/Understanding/on-input.html), which counts changing a list's option as changing a setting. On a category or tag page the heading shows the archive's name in place of "All Posts", and both `_layouts/archive.html` and `_includes/hero/archive.html` read that name from `_includes/archive-name.html`.

The `Articles` category is shown to readers as "Posts" through `_data/category_labels.yml`, and its URL stays `/category/articles/`. Front matter cannot use `Posts`, because jekyll-paginate-v2 sets `all_categories['posts']` to every post (`paginationModel.rb`), so `/category/posts/` paginated all 43 posts while its filter count said 24. Any template that prints a category name reads it through that map.

### Post page

`_layouts/post.html` renders the hero (`_includes/hero/article.html`) in the sky and the body, sidebar, and Related Posts in the night. From the large breakpoint the post's `thumbnail`, or its `image` when it has none, sits over the mountains, which `.sky--article` pulls up 320px behind it. The body is wrapped in `.article-body`, which posts, case studies, and content pages all share. Its element rules (`p`, `a`, headings, lists, images) only match elements without a class, so the cards, callout titles, and career timeline a body can hold keep their own styles. `_reading-progress.js` and `_table-wrapper.js` select `.article-body`.

"On this page" comes from `_includes/on-this-page.html`, which splits the rendered content on `<h2` and lists every heading with an `id`. kramdown gives Markdown headings one; a callout's `<h2 class="callout__title">` has none, so the layout adds one from its text (`TL;DR` becomes `tl-dr`). The include renders a sidebar panel shown from the large breakpoint and a collapsed `<details>` shown below it, and only one is displayed at a time. Every element with an `id` inside `.article-body` has a `scroll-margin-top`, so a jump from "On this page" or a `#fragment` in the URL stops below the reading progress bar fixed at the top of the window. The hero's byline reads `name`, `jobTitle`, and `avatar` from `_data/authors.yml`, and the sidebar has no author card or tag list.

Do not put "facebook" in an image filename. In December 2026, Brave Shields blocked several post images named like `docker-notes-1200x630-facebook-share.webp`, so their tiles and post heroes rendered empty for anyone using it, while Chromium and Firefox without an ad blocker loaded them. The 17 such files were renamed after their post slugs, which is the convention to follow.

The sidebar panel is the last item in the aside on posts, case studies, and content pages, and it sticks to the top of the window while the article scrolls. The aside is stretched to the height of the article, which releases the panel when the article ends, and it is a flex column because a sticky grid item is held to its own grid area. `_sticky-toc.js` adds `toc--sticky` only when the whole panel fits in the window, so a list taller than the screen scrolls with the page. Anything placed after the panel in the aside would sit under it once it sticks.

Code blocks keep Prism's okaidia layout, line-numbers, and toolbar plugins. `prism-styles.scss` replaces the colors with the 2027 palette, each at least 4.5:1 on the panel, and turns the toolbar into an always-visible header bar with the language on the left and Copy on the right, with no fade. `_code-scroll.js` gives a `<code>` whose lines run past its width `tabindex="0"`, `role="region"`, and a label such as "JavaScript code", because Chrome before [version 132](https://developer.chrome.com/blog/keyboard-focusable-scrollers) does not let the keyboard reach a scroller with nothing focusable inside it, and the browserslist floor is Chrome 109. It also adds `code-scroll--more` to the `<pre>`, which shows a fade on the right edge until the reader scrolls to the end, and `code-scroll--scrolled`, which shows one on the left once the reader scrolls away from the start.

In a block with line numbers the `<code>` element scrolls sideways and the `<pre>` does not, so the numbers stay in place beside their lines. The plugin puts the gutter inside `<code>`, and `<code>` is set to `position: static` so the gutter's containing block is the `<pre>`, which is outside the scroller. Setting `position: relative` back on `<code>` makes the numbers scroll away with the code again. The `<pre>` has no left padding, and `<code>` pads its text by the gutter width (`$gutter-width`, 3.8em), so the scroller starts under the gutter and scrolled code passes behind the numbers. The gutter's background is 90% opaque, so that code still shows faintly.

### Content collections

| Directory           | Purpose                                                                                             | Jekyll output |
| ------------------- | --------------------------------------------------------------------------------------------------- | ------------- |
| `_posts/`           | Blog posts (articles, snippets)                                                                     | Yes           |
| `_case_studies/`    | Portfolio case studies: homepage cards, individual pages, and the `/case-studies/` archive          | Yes           |
| `_coding_projects/` | Coding project cards on homepage and `/coding-projects/` archive; entries support a `featured` flag | No            |

**`_case_studies/` body content is rendered as raw HTML** on each case study page — treat as trusted first-party content only. (There was once a homepage gallery modal; the cards in `_includes/work-card.html` now link to the individual pages, and the modal's styles were deleted in August 2026.)

**Card fields.** Case studies and coding projects take an optional `summary`, the shorter text shown on a card, which falls back to `description`. A case study's optional `stats` (a list of `value` and `label`) fills the row of figures under its hero image, and every number in it has to appear in that case study's body. Its optional `meta_tech` lists the two technologies shown after the year on the home page card. A coding project's `home: true` puts it on the home page, and `illustration` (`terminal` or `popup`) picks the drawing in `_includes/project-art.html` shown at the top of its card; a terminal shows the project's `terminal` list, one line each. Featured projects open `/coding-projects/` in the sky and the rest are listed below as rows. The home page shows the two case studies with the highest `order`, names the next three in the "Also" line, and counts the rest.

**Case study ordering** is controlled by an `order:` integer in each case study's front matter, not the filename prefix. The archive (`_includes/hero/case-studies.html` for the featured row in the sky, `_includes/case-study-archive.html` for the rest), the home page, and the "More Case Studies" block in `_layouts/case-study.html` all sort by `order` descending, so a higher number sits higher on the page. Featured entries and the rest (`featured: false`, shown under the "Additional Case Studies" heading) render as separate grids but share this one sort. The year ranges in the archive's intro and subtitle are read from `year` by `_includes/year-range.html`. Existing values step by 10 (`140` down to `10`).

The values are sequenced newest first by the `year:` in each entry's front matter, so the two grids read as one descending timeline. A range like `2022 to 2025` sorts on its end year, and entries sharing a year keep the relative order they already had. Seismic is the one exception, held above Teleport Atlas so it leads the featured row even though Teleport Atlas is the more recent entry. Adding a case study means picking the `order` that puts it in its chronological slot and renumbering the entries below it, since the sort is on `order` and not on `year`. Case study filenames are just the slug (e.g. `teleport-atlas.md`), with no numeric prefix.

**`seo_title`** is optional on any page. `_includes/head.html` uses it in `<title>`, `og:title`, and `twitter:title` in place of `title`, still followed by " - DigitalBlake", and nothing else reads it, so the cards, the hero, the breadcrumb, and the JSON-LD keep the short `title`. Every case study sets one, because a client's name alone does not tell a searcher what the page is about, and the home page sets one in place of `Home`. `test/site-contract.test.mjs` checks all three titles on each post, each case study, and each root page with a `permalink`.

`year:` is a string, rendered as the meta line above the card title in every case study grid. It is optional in the templates, so an entry without one renders a card with no year. Write it as `2021` or `2021 to 2022`, since `_includes/year-range.html` reads the first and last four characters as the years.

### Post front matter

```yaml
---
layout: post
title: 'Title'
seo_title: 'Title in search results' # optional, see seo_title above
description: 'SEO description'
date: YYYY-MM-DD HH:MM:SS -0500
modified_date: YYYY-MM-DD HH:MM:SS -0500 # optional
categories: ['Category']
tags: ['tag1', 'tag2']
image: '/assets/uploads/YYYY/MM/filename.webp'
thumbnail: '/assets/uploads/YYYY/MM/filename.webp' # optional, see below
author: 'author_slug' # optional, defaults to site.author.id
---
```

`image` is the social share image. `_includes/head.html` reads its `og:image:width` and `og:image:height` from `_data/image_dimensions.json` and leaves both out when the image is not listed there, so run `build:image-dimensions` after adding one. Post tiles and cards show `thumbnail` when it is set and `image` otherwise, through `_includes/post-image.html`, and the top of the post page picks between them the same way in `_includes/hero/article.html`. Set `thumbnail` when `image` is a share card with the title set in it, since a tile crops the card and shows pieces of the words. The posts that have a `thumbnail` use the photo that `script/render-article-og.mjs` rendered their share card from. When `_data/image_dimensions.json` lists the 640px copy from `build:post-thumbnails`, the include loads it and offers the full file through `srcset`. Otherwise it loads the full file.

Related Posts under a post in a guide shows the guide posts published just before and after it, one older and two newer, or the three nearest at either end of the guide. Tag matches, newest first, fill any slots left over, and they fill all three for a post in no guide. When Related Posts showed only the newest tag matches, 12 of the 21 posts from before 2022 got no Related Posts link from any other post, and Google had not crawled several of them. `test/site-contract.test.mjs` fails if any post in a guide with two or more posts gets no Related Posts link from another post.

New post filenames follow the pattern `YYYY-MM-DD-slug.md`. Use the current date/time in America/Chicago (CT) for both the filename and `date` field.

### Pillar pages (topic clusters)

Pillar pages are hand-written, **indexable** topic hubs under `/guides/` that link out to every article in a cluster, with each article linking back (bidirectional hub-and-spoke for topical authority). They are distinct from the `noindex` `/category/` and `/tag/` archives and sit alongside them. The system is registry-driven, so adding articles is front-matter only.

**Registry — `_data/pillars.yml`:** each pillar is keyed by id with `title`, `url` (always `/guides/<slug>/`), and `description`. This is the single source of truth, read by the hub page, the per-post backlink, the `/guides/` index, and the `CollectionPage` JSON-LD.

**To add an existing post to a pillar** (the common case): add two keys to its front matter — nothing else needs editing.

```yaml
pillar: claude-code-ai # must match a key in _data/pillars.yml
pillar_section: apps # optional grouping: which section's card grid it appears in
```

Membership is explicit via `pillar` (not the broad tag), so tangential posts are not swept in. On the next build the post automatically: gets a "Part of the guide" backlink (`_layouts/post.html`, via the registry); appears as a card in the hub's matching section; and is added to the hub's `CollectionPage`/`ItemList` JSON-LD.

**To create a new pillar:**

1. Add an entry to `_data/pillars.yml` (its `url` must be `/guides/<slug>/`).
2. Create `<slug>.md` at the repo root with `layout: content-page`, `permalink: /guides/<slug>/`, `pillar: <id>`, and a `toc:` list (each item has `label` + `anchor`; include a `Brief` item linking to `#top`). Write intro prose, then per section an `<h2 id="...">`, short prose, and `{% include article-card-grid.html pillar='<id>' section='<section>' %}`.
3. Tag the cluster posts as above.

The `/guides/` index (`guides.md`) lists every registry entry automatically — no edit needed. A guide's `toc:` list fills the "On this page" box in the sidebar (and the collapsed disclosure on phones); a `content-page` without `toc:` builds that list from its `##` headings instead, and `wide: true` drops the sidebar. The sidebar also lists the other guides. The `CollectionPage` JSON-LD and the `Guides` breadcrumb level for `/guides/*` pages are wired in `_includes/head.html` and `_includes/jsonld-breadcrumb.html`.

`_layouts/content-page.html` also reads `intro` (the paragraph under the title; a guide falls back to its `description`), `eyebrow`, `glance` (a list of `label` and `value` shown as an "At a glance" box), and `cta: true` (adds the "Want to get in touch?" box under the body, which only About sets, since on other pages it repeated the footer's links). In the hero, `contact: true` adds the resume PDF, LinkedIn, and email buttons, which Resume sets, and `links` (a list of `label` and `url`) adds a row of buttons, which the 404 uses. A page with no body, such as the 404, renders its hero only.

### Authors

Defined in `_data/authors.yml`. The custom plugin `_plugins/author_pages.rb` generates paginated author archive pages at build time.

### Syntax highlighting

Rouge is disabled. **Prism.js** handles all syntax highlighting, bundled by esbuild with plugins: `line-numbers`, `normalize-whitespace`, `toolbar`, `show-language`, `copy-to-clipboard`.

### Search Console feedback loop

`script/sync-search-console.mjs` (`pnpm run sync:search-console`) pulls Google Search Console data — Search Analytics (top queries/pages), Sitemaps, and URL Inspection (per-URL index/coverage state) — and writes a private diagnostic report to `tmp/search-console/report.json` and `report.md`. It also derives a flat `issues[]` list (not indexed, robots-blocked, canonical mismatch, sitemap errors, high-impression/low-CTR queries).

This output is **diagnostic data, not site content**: it lives under `tmp/` (gitignored), never `_data/`, so it is not published.

Auth: a Google Cloud service account whose `client_email` is added as a user on the property in Search Console. Provide the JSON key at `secrets/gsc-service-account.json` (gitignored) or set `GSC_SERVICE_ACCOUNT_KEY`. Set `GSC_SITE_URL` to match the registered property exactly — a URL-prefix property (`https://digitalblake.com/`) or a Domain property (`sc-domain:digitalblake.com`); for a Domain property the https origin is derived automatically (override with `GSC_BASE_URL`). Copy `.env.example` → `.env` (loaded into the container) to configure. This is **local and on-demand** — it is not wired into the build or CI.

**Workflow for Claude:** run the sync, read `tmp/search-console/report.md` (issues first), then propose edits for the flagged issues and apply them only on the user's approval. Typical fix targets: post front matter (`description`, `image`, canonical), the robots/canonical/meta logic in `_includes/head.html`, titles and internal linking for low-CTR queries, and sitemap/`robots.txt` problems.

**The sync inspects only the URLs in the sitemap.** A Search Console notice about any other URL does not show up in the report. In December 2026 a "Duplicate without user-selected canonical" notice was for `Blake-Cerecero-Resume.pdf?v=2` and `?v=13`, which are not in the sitemap. A Cloudflare rule now sends the canonical header for that PDF, and its settings are in the `## Deployment` section of `README.md`. Keep the `?v=` number on `resume_url` in `_config.yml` and raise it when the PDF changes, since the file is served with a one-year cache. Renaming or moving the PDF also means updating the Cloudflare rule.

### Pre-commit hooks

Husky runs lint-staged on commit:

- gitleaks v8.30.1 scans staged files for leaked secrets/API keys (runs before lint-staged; blocks the commit if a secret is found)
- Prettier formats all staged files
- ESLint auto-fixes staged JS/MJS
- stylelint auto-fixes staged SCSS
- ImageMagick optimizes staged images and auto-generates WebP variants

### Dependency updates

`pnpm-workspace.yaml` sets `minimumReleaseAge: 10080` (7 days) as a supply-chain gate, so **any version published in the last week will not install**: `pnpm install` fails with `ERR_PNPM_NO_MATURE_MATCHING_VERSION` rather than falling back to the newest mature version. `pnpm outdated` reports gate-eligible versions, so treat its "Latest" column as the real upgrade target. A fresh security patch that must land inside the window needs a temporary entry in `minimumReleaseAgeExclude` with a dated comment, removed once it ages out.

`.github/dependabot.yml` sets `cooldown.default-days: 7` on the npm ecosystem to match. Without it, Dependabot proposes the absolute latest version and its update job fails against the gate. Cooldown covers version updates only; security updates still arrive immediately and can hit the gate.

`trustPolicy: no-downgrade` sits beside the age gate and catches what it cannot. A hijacked release that waits out seven days still passes `minimumReleaseAge`; it does not pass a check on whether the publisher evidence got weaker than an earlier version of the same package had. If an upgrade fails on trust rather than age, read the release before reaching for `trustPolicyExclude`.

`verifyDepsBeforeRun: error` checks `node_modules` against the lockfile before `pnpm run` and `pnpm exec`, and fails with `ERR_PNPM_VERIFY_DEPS_BEFORE_RUN` when they disagree. The fix is `pnpm install`, through Docker. pnpm's default for this setting is `install`, which reinstalls instead of stopping; `error` is set because `node_modules` is bind-mounted and a host `pnpm` swaps the esbuild binary for the wrong platform, which is worth a hard stop rather than a silent repair. It does not gate `pnpm install` itself, so it would not have caught the stale modules directory that blocked the 12.3.4 upgrade.

Lockfile-changing installs need `pnpm install --no-frozen-lockfile`, since `frozenLockfile: true` is set repo-wide.

### CI/CD

GitHub Actions (`.github/workflows/deploy.yml`) triggers on push to `main`: installs deps → security scans (`pnpm audit`, Snyk for npm/Gemfile/code) → builds styles/scripts → hashes assets → `jekyll build` → `htmlproofer` → deploys to GitHub Pages (custom domain `digitalblake.com`).

**Registry signatures are checked separately from advisories and are not split.** `pnpm audit signatures` verifies that every installed tarball matches what the registry signed, and it blocks the deploy for dev and production packages alike. A failure there means the bytes are not what was published, which is not a severity judgment the way an advisory is.

**Dependency advisories are split by whether the package ships.** `pnpm audit --prod` and `snyk test` without `--dev` block the deploy. The matching `--dev` runs are `continue-on-error: true`, so they report but do not gate. The only production dependency is `prismjs`; everything else runs in CI or on a laptop against this repo's own source and then exits, and the advisories there have been almost entirely parser denial-of-service. Before this split, a quadratic-complexity bug in a linter's YAML parser could stop a static site from deploying, and roughly half a dozen commits went to nothing but chasing those.

This is **not** the supply-chain control, and the split does not weaken it. A hijacked dev package running a postinstall script is a real threat; it is handled by `minimumReleaseAge`, `blockExoticSubdeps`, and `verifyStoreIntegrity` in `pnpm-workspace.yaml`. `snyk code test` scans first-party source and stays blocking.

CI does **not** run `build:images`, `build:post-thumbnails`, `build:image-dimensions`, `cache:thumbnails`, `build:fonts`, or `build:starfield`. Their outputs (optimized images, the 640px post thumbnails, the `_data/image_dimensions.json` size manifest, cached thumbnails, the subset WOFF2, the star tiles) are committed to the repo and used as-is. Regenerate and commit them locally when their inputs change. After adding or replacing images, run `build:images`, then `build:post-thumbnails`, then `build:image-dimensions`, and commit the updated manifest so content-image `width`/`height` stay correct. `build:post-thumbnails` skips a thumbnail that already exists, so a replaced post image needs its `-640.webp` deleted first. `test/content.test.mjs` fails when a post's 640px copy is missing.

`build:images` and `build:fonts` are both idempotent: re-running them on unchanged inputs leaves the working tree clean. If either one reports a change you did not expect, that is a real signal, not noise. `build:images` skips any image it cannot make at least 1% smaller (JPEG re-encoding is lossy, so an in-place re-encode never converges), but always strips embedded EXIF/IPTC/XMP/ICC profiles regardless of size. `build:fonts` pins `SOURCE_DATE_EPOCH`, because fonttools otherwise stamps the current time into `head.modified` and every build emits different bytes. Do not change that epoch constant; it would rewrite the shipped WOFF2 for no reason.

`build:fonts` also keeps every character it finds in the content it scans, on top of a fixed unicode range. That scan covers published content only. `SCAN_ROOT_SKIP` in `script/build-fonts.mjs` holds the root markdown files that `_config.yml` excludes from the site, currently `CLAUDE.md` and `README.md`. Without it, a character typed into this file rewrote the WOFF2 and changed its hashed URL, so every visitor re-downloaded the font for a glyph the site never renders. Add a root doc file to that set when you add one to `exclude:`. A new post that uses a character outside the fixed range still changes the font, and that one is correct.
