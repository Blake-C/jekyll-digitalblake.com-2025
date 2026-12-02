/**
 * Marks a code block whose lines run past its width. The <code> element is the
 * scroller (see prism-styles.scss). Chrome makes a scroller with nothing
 * focusable in it reachable by keyboard only from version 132, and the
 * browserslist floor is Chrome 109, so an overflowing one gets tabindex="0",
 * role="region", and a name (WCAG 2.1.1). `code-scroll--more` shows a fade on
 * the right edge until the reader has scrolled to the end of the longest line,
 * and `code-scroll--scrolled` shows one on the left once they scroll away from
 * the start.
 */

const MORE_CLASS = 'code-scroll--more'
const SCROLLED_CLASS = 'code-scroll--scrolled'

function labelFor(pre) {
	const language = pre.parentElement?.querySelector('.toolbar-item > span')?.textContent?.trim()
	return language ? `${language} code` : 'Code'
}

function update(code) {
	const pre = code.parentElement
	const overflows = code.scrollWidth > code.clientWidth + 1

	if (overflows) {
		code.setAttribute('tabindex', '0')
		code.setAttribute('role', 'region')
		code.setAttribute('aria-label', labelFor(pre))
	} else {
		code.removeAttribute('tabindex')
		code.removeAttribute('role')
		code.removeAttribute('aria-label')
	}

	const atEnd = code.scrollLeft + code.clientWidth >= code.scrollWidth - 1
	pre.classList.toggle(MORE_CLASS, overflows && !atEnd)
	pre.classList.toggle(SCROLLED_CLASS, overflows && code.scrollLeft > 1)
}

export default function initCodeScroll() {
	const blocks = document.querySelectorAll('pre.line-numbers > code')
	if (!blocks.length) return

	const observer = new ResizeObserver(entries => entries.forEach(entry => update(entry.target)))

	blocks.forEach(code => {
		code.addEventListener('scroll', () => update(code), { passive: true })
		observer.observe(code)
	})
}
