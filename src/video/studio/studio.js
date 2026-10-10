// Stage controls for the product video. Scenes call these through
// page.eval("studio.…"); every animation returns a promise that resolves when
// it ends, so a scene can await it or let it run alongside other steps.

const $ = selector => document.querySelector(selector)
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

const EASE = {
  inOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
  out: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  back: 'cubic-bezier(0.34, 1.4, 0.64, 1)'
}

const LOGO = `
<svg viewBox="0 0 1024 1024" aria-hidden="true">
  <g fill="#FF5A26">
    <rect class="logo-line" style="animation-delay:1.25s" x="79" y="592" width="30" height="30" rx="15"/>
    <rect class="logo-line" style="animation-delay:1.15s" x="133" y="592" width="148" height="30" rx="15"/>
    <rect class="logo-line" style="animation-delay:1.05s" x="167" y="516" width="134" height="30" rx="15"/>
    <rect class="logo-line" style="animation-delay:1.1s" x="167" y="668" width="134" height="30" rx="15"/>
  </g>
  <rect class="logo-panel" x="364" y="415" width="470" height="458" rx="83" fill="none" stroke="#FAFAFA" stroke-width="34"/>
  <g fill="none" stroke="#FAFAFA" stroke-width="26">
    <rect class="logo-ring" style="animation-delay:.35s" x="448" y="497" width="106" height="106" rx="22"/>
    <rect class="logo-ring" style="animation-delay:.45s" x="644" y="497" width="106" height="106" rx="22"/>
    <rect class="logo-ring" style="animation-delay:.55s" x="448" y="685" width="106" height="106" rx="22"/>
  </g>
  <g fill="#FAFAFA">
    <rect class="logo-pop" style="animation-delay:.8s" x="487" y="535" width="28" height="28" rx="9"/>
    <rect class="logo-pop" style="animation-delay:.85s" x="683" y="535" width="28" height="28" rx="9"/>
    <rect class="logo-pop" style="animation-delay:.9s" x="487" y="723" width="28" height="28" rx="9"/>
  </g>
  <g fill="#FF5A26">
    ${[
      [601, 644, 36],
      [663, 644, 36],
      [725, 644, 92],
      [601, 700, 36],
      [663, 700, 36],
      [601, 756, 36],
      [663, 756, 36],
      [725, 756, 36]
    ]
      .map(
        ([x, y, h], i) =>
          `<rect class="logo-pop" style="animation-delay:${0.7 + i * 0.05}s" x="${x}" y="${y}" width="40" height="${h}" rx="10"/>`
      )
      .join('')}
  </g>
  <g class="logo-cloche" style="animation-delay:.95s">
    <g transform="rotate(18.8 655 418)" fill="#FF5A26">
      <rect x="620" y="122" width="70" height="40" rx="20"/>
      <rect x="631" y="152" width="48" height="40" rx="16"/>
      <path fill-rule="evenodd" d="M415 386 A240 204 0 0 1 895 386 Z M459 351 A200 170 0 0 1 580 228 L593 256 A165 140 0 0 0 494 357 Z"/>
      <rect x="367" y="396" width="582" height="48" rx="24"/>
    </g>
  </g>
</svg>`

/** Where each piece sits: its center, scale, rotation in degrees and opacity. */
const state = new Map()

function place(el, st) {
  const { x, y, s = 1, r = 0, o = 1 } = st
  return {
    transform: `translate(${x - el.offsetWidth / 2}px, ${y - el.offsetHeight / 2}px) scale(${s}) rotate(${r}deg)`,
    opacity: o
  }
}

function set(id, st) {
  const el = $(`#${id}`)
  const next = { ...(state.get(id) ?? { x: -2000, y: -2000 }), ...st }
  state.set(id, next)
  Object.assign(el.style, place(el, next))
}

/** Moves a piece to a new state over `ms` milliseconds. */
async function move(id, st, ms = 900, ease = 'inOut') {
  const el = $(`#${id}`)
  const from = state.get(id) ?? { x: -2000, y: -2000 }
  const to = { ...from, ...st }
  state.set(id, to)
  const animation = el.animate([place(el, from), place(el, to)], {
    duration: ms,
    easing: EASE[ease] ?? ease,
    fill: 'forwards'
  })
  await animation.finished
  Object.assign(el.style, place(el, to))
  animation.cancel()
}

let cameraState = { x: 720, y: 405, s: 1 }
function cameraTransform({ x, y, s }) {
  return `translate(${720 - x * s}px, ${405 - y * s}px) scale(${s})`
}

/** Points the camera at (x, y) on the stage and zooms by `s`. */
async function camera(st, ms = 1200, ease = 'inOut') {
  const world = $('#world')
  const to = { ...cameraState, ...st }
  const animation = world.animate(
    [
      { transform: cameraTransform(cameraState) },
      { transform: cameraTransform(to) }
    ],
    { duration: ms, easing: EASE[ease] ?? ease, fill: 'forwards' }
  )
  cameraState = to
  await animation.finished
  world.style.transform = cameraTransform(to)
  animation.cancel()
}

/** Sizes an iframe's layout viewport, in CSS pixels. */
function frameSize(name, width, height) {
  const frame = document.querySelector(`iframe[name="${name}"]`)
  frame.style.width = `${width}px`
  frame.style.height = `${height}px`
}

/** Loads a URL into the named iframe and resolves once it has loaded. */
function load(name, url) {
  const frame = document.querySelector(`iframe[name="${name}"]`)
  return new Promise(resolve => {
    frame.addEventListener('load', () => resolve(true), { once: true })
    frame.src = url
  })
}

/** Converts a point inside an iframe to stage viewport coordinates. */
function toTop(name, x, y) {
  const frame = document.querySelector(`iframe[name="${name}"]`)
  const box = frame.getBoundingClientRect()
  const scale = box.width / frame.offsetWidth
  return { x: box.left + x * scale, y: box.top + y * scale }
}

function chapter(num, label) {
  const el = $('#chapter')
  if (!num) {
    el.classList.remove('on')
    return
  }
  el.querySelector('.num').textContent = num
  const text = el.querySelector('.label')
  text.textContent = label
  text.classList.remove('swap')
  void text.offsetWidth
  text.classList.add('swap')
  el.classList.add('on')
}

/**
 * Draws a ring around a rectangle given in an iframe's coordinates, kept
 * inside the iframe's visible area so it never spills past the window.
 */
function ring(name, rect, badge) {
  const pad = 6
  const frame = document
    .querySelector(`iframe[name="${name}"]`)
    .getBoundingClientRect()
  const a = toTop(name, rect.x, rect.y)
  const b = toTop(name, rect.x + rect.width, rect.y + rect.height)
  const left = Math.max(a.x - pad, frame.left + 2)
  const top = Math.max(a.y - pad, frame.top + 2)
  const right = Math.min(b.x + pad, frame.right - 2)
  const bottom = Math.min(b.y + pad, frame.bottom - 2)
  const world = $('#world').getBoundingClientRect()
  const k = world.width / 1440
  const el = document.createElement('div')
  el.className = 'ring'
  Object.assign(el.style, {
    left: `${(left - world.left) / k}px`,
    top: `${(top - world.top) / k}px`,
    width: `${(right - left) / k}px`,
    height: `${(bottom - top) / k}px`
  })
  if (badge) {
    const tag = document.createElement('div')
    tag.className = 'badge'
    tag.textContent = badge
    el.appendChild(tag)
  }
  $('#rings').appendChild(el)
  return true
}

async function clearRings() {
  const rings = [...document.querySelectorAll('.ring')]
  rings.forEach(el => el.classList.add('out'))
  await sleep(350)
  rings.forEach(el => el.remove())
}

/** The camera finds the QR code and offers to open the link. */
async function scan() {
  await sleep(900)
  $('#cam').classList.add('locked')
  await sleep(600)
}

function bannerPoint() {
  const box = $('#cam-banner').getBoundingClientRect()
  return { x: box.left + box.width * 0.4, y: box.top + box.height / 2 }
}

async function openApp() {
  $('#cam').classList.add('gone')
  await sleep(600)
}

/** Circle wipe in `color` from the center, covering the stage. */
async function iris(color, ms = 900) {
  const el = $('#iris')
  el.style.background = color
  const animation = el.animate(
    [{ transform: 'scale(0)' }, { transform: 'scale(1)' }],
    {
      duration: ms,
      easing: EASE.inOut,
      fill: 'forwards'
    }
  )
  await animation.finished
  el.style.transform = 'scale(1)'
  animation.cancel()
}

/** Fades the wipe away to show the scene under it. */
async function clearIris(ms = 450) {
  const el = $('#iris')
  await el.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: ms,
    easing: 'ease'
  }).finished
  el.style.transform = 'scale(0)'
}

const words = (text, delay, step) =>
  text
    .split(' ')
    .map(
      (word, i) =>
        `<span class="word${word.startsWith('*') ? ' accent' : ''}" style="animation-delay:${(delay + i * step).toFixed(2)}s">${word.replace('*', '')}</span>`
    )
    .join(' ')

/** Opening title: the logo assembles, then the promise and the feature list. */
function intro() {
  const el = $('#title')
  el.innerHTML = `
    ${LOGO}
    <div class="wordmark">${words('Grubbitt', 1.3, 0)}</div>
    <div class="headline">${words('Run Service From One *QR *Code', 2.0, 0.12)}</div>
    <div class="chips">${['QR Ordering', 'Live Orders', 'Billing', 'Reports']
      .map(
        (chip, i) =>
          `<div class="chip" style="animation-delay:${3.2 + i * 0.12}s">${chip}</div>`
      )
      .join('')}</div>`
  el.classList.add('on')
  return true
}

/** Closing title with the call to action. */
function outro() {
  const el = $('#title')
  el.innerHTML = `
    ${LOGO}
    <div class="wordmark">${words('Grubbitt', 1.3, 0)}</div>
    <div class="cta" style="animation-delay:1.9s">Start for Free</div>
    <div class="site" style="animation-delay:2.3s">grubbitt.com</div>`
  el.classList.add('on')
  return true
}

/** Lays out the pieces for one kind of scene, with nothing animating. */
function layout(name) {
  for (const id of ['tent', 'paper', 'desk', 'phone'])
    set(id, { x: -2000, y: -2000, s: 1, r: 0, o: 1 })
  if (name === 'intro') $('#title').classList.add('on')
  if (name === 'guest') {
    frameSize('desk', 1100, 700)
    set('tent', { x: 470, y: 420, s: 1, r: -3 })
    set('phone', { x: 1250, y: 1300, s: 0.74, r: 14 })
    set('desk', { x: 1900, y: 420, s: 0.8 })
  }
  if (name === 'desk') {
    frameSize('desk', 1360, 780)
    set('desk', { x: 720, y: 440, s: 0.86 })
    set('paper', { x: -400, y: 640, s: 0.9, r: -16 })
  }
  return true
}

window.studio = {
  set,
  move,
  camera,
  load,
  frameSize,
  toTop,
  chapter,
  ring,
  clearRings,
  scan,
  bannerPoint,
  openApp,
  iris,
  clearIris,
  intro,
  outro,
  layout,
  url: text => ($('#desk-url').textContent = text)
}

layout(location.hash.slice(1) || 'desk')
