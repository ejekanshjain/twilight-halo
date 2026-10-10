import type { Browser } from './toolkit/browser'
import { sleep } from './toolkit/browser'
import type { Stage } from './toolkit/stage'

// Scene helpers for the studio page: find things inside the phone and desk
// iframes, point the fake cursor at them, and tap, type or scroll there.

export type FrameName = 'phone' | 'desk'

/**
 * What to point at inside a frame: visible text, or a CSS selector. `near`
 * picks the match inside the closest card that also shows that text.
 */
export type Target = {
  text?: string
  selector?: string
  near?: string
  /** Match the whole text instead of its start. */
  exact?: boolean
  /** Match text anywhere inside, for buttons with badges around the label. */
  contains?: boolean
}

// Runs inside the frame. Returns the center and box of the best match.
const FIND = `(target) => {
  const visible = el => {
    const b = el.getBoundingClientRect()
    const s = getComputedStyle(el)
    return b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight && s.visibility !== 'hidden' && s.opacity !== '0'
  }
  // textContent needs no layout, which keeps searches cheap on large pages
  const text = el => (el.textContent || '').replace(/\\s+/g, ' ').trim()
  const matches = el => !target.text || (target.exact ? text(el) === target.text : target.contains ? text(el).includes(target.text) : text(el).startsWith(target.text))
  // An open list or dialog takes the search, as it covers the page behind it
  const layer = selector => [...document.querySelectorAll(selector)].filter(visible).at(-1)
  let scope = layer('[role=listbox], [role=menu]') || layer('[role=dialog], [role=alertdialog]') || document
  if (target.near) {
    const anchor = [...document.querySelectorAll('body *')].find(el => visible(el) && el.children.length === 0 && text(el) === target.near)
    if (!anchor) return null
    scope = anchor
    while (scope.parentElement && !(target.selector ? scope.querySelector(target.selector) : [...scope.querySelectorAll('button, a, label, [role=button]')].some(matches))) scope = scope.parentElement
  }
  const pool = target.selector
    ? [...scope.querySelectorAll(target.selector)].filter(matches)
    : [...scope.querySelectorAll('button, a, label, [role=button], [role=tab], [role=option], [role=menuitem], input, textarea, h1, h2, h3, h4, p, span, div, td')]
        .filter(el => matches(el) && ![...el.children].some(matches))
  const el = pool.filter(visible).sort((a, b) => {
    const area = e => e.getBoundingClientRect().width * e.getBoundingClientRect().height
    return area(a) - area(b)
  })[0]
  if (!el) return null
  const rect = e => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, width: b.width, height: b.height } }
  const box = rect(el)
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box, card: scope === document ? box : rect(scope) }
}`

/** Builds the helpers for one scene. */
export function director(s: Stage, page: Browser) {
  const studio = <T = unknown>(call: string) => page.eval<T>(`studio.${call}`)
  const inFrame = <T = unknown>(frame: FrameName, js: string) =>
    page.frameEval<T>(frame, js)

  type Box = { x: number; y: number; width: number; height: number }
  type Found = { x: number; y: number; box: Box; card: Box }

  /** Finds a target inside a frame, waiting up to `timeoutMs` for it to show. */
  async function locate(frame: FrameName, target: Target, timeoutMs = 10_000) {
    const deadline = Date.now() + timeoutMs
    let problem = ''
    for (;;) {
      const found = await inFrame<Found | null>(
        frame,
        `(${FIND})(${JSON.stringify(target)})`
      ).catch((error: Error) => ((problem = error.message), null))
      if (found) {
        const top = await studio<{ x: number; y: number }>(
          `toTop(${JSON.stringify(frame)}, ${found.x}, ${found.y})`
        )
        return { ...top, box: found.box, card: found.card }
      }
      if (Date.now() > deadline)
        throw new Error(
          `The ${frame} screen never showed ${JSON.stringify(target)}, so the scene cannot go on. ${problem}`.trim()
        )
      await sleep(150)
    }
  }

  return {
    studio,
    inFrame,
    locate,

    /** Glides the cursor to a target and clicks it. */
    async tap(frame: FrameName, target: Target, ms = 650) {
      const point = await locate(frame, target)
      await s.move(point.x, point.y, ms)
      await sleep(120)
      await s.click()
    },

    /** Glides the cursor to a target without clicking, for hover states. */
    async point(frame: FrameName, target: Target, ms = 650) {
      const point = await locate(frame, target)
      await s.move(point.x, point.y, ms)
      return point
    },

    /** Types into the focused field one character at a time. */
    async type(text: string, perCharMs = 55) {
      for (const char of text) {
        await page.send('Input.insertText', { text: char })
        await sleep(perCharMs)
      }
    },

    /** Waits until an expression is truthy inside a frame. */
    async waitIn(frame: FrameName, expression: string, timeoutMs = 15_000) {
      const deadline = Date.now() + timeoutMs
      while (
        !(await inFrame<boolean>(frame, `Boolean(${expression})`).catch(
          () => false
        ))
      ) {
        if (Date.now() > deadline)
          throw new Error(
            `The ${frame} screen never matched ${expression}, so the scene cannot go on.`
          )
        await sleep(150)
      }
    },

    /** Smoothly scrolls a frame, or a scrolling element inside it. */
    async scrollIn(
      frame: FrameName,
      dy: number,
      ms = 1200,
      container?: string
    ) {
      await inFrame(
        frame,
        `new Promise(done => {
          const el = ${container ? `document.querySelector(${JSON.stringify(container)})` : 'document.scrollingElement'}
          el.style.scrollBehavior = 'auto'
          const from = el.scrollTop
          const to = Math.max(0, Math.min(from + ${dy}, el.scrollHeight - el.clientHeight))
          const t0 = performance.now()
          const ease = p => p < .5 ? 4*p*p*p : 1 - Math.pow(-2*p + 2, 3) / 2
          ;(function step(now) {
            const p = Math.min(1, (now - t0) / ${ms})
            el.scrollTop = from + (to - from) * ease(p)
            p < 1 ? requestAnimationFrame(step) : done(true)
          })(t0)
        })`
      )
    },

    /** Makes the app in a frame refetch its live data, as it does when you return to the tab. */
    refresh(frame: FrameName) {
      return inFrame(
        frame,
        `document.dispatchEvent(new Event('visibilitychange', { bubbles: true })), true`
      )
    },

    /** Hides development overlays and scrollbars inside a frame. */
    tidy(frame: FrameName) {
      return inFrame(
        frame,
        `(() => {
          const style = document.createElement('style')
          // The app scrolls smoothly; scenes measure positions right after
          // scrolling, so the page must already be where it ends up
          style.textContent = 'nextjs-portal { display: none !important } *::-webkit-scrollbar { display: none } * { scrollbar-width: none; scroll-behavior: auto !important }'
          document.head.appendChild(style)
          return true
        })()`
      )
    },

    /** Switches the cursor between a pointer arrow and a fingertip. */
    touch(on: boolean) {
      return page.eval(`__pv.cursor.classList.toggle('touch', ${on}), true`)
    }
  }
}
