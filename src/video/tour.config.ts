// The homepage product video: a guest orders from Table 4 at The Green Fork,
// the team serves and bills it, then the owner reads the numbers. Scenes run
// on the studio page (studio/), which frames the real app in a phone and a
// browser window. Each scene path has its own query string so the studio
// reloads between scenes; the hash picks the layout. The project README
// explains how to rebuild the video.

import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { QRCodeSVG } from 'qrcode.react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { DEMO_TABLE } from '~/lib/constants'
import { siteConfig } from '~/lib/siteConfig'
import { tableMenuPath } from '~/lib/table-code'
import { GUEST, RESTAURANT_SLUG } from './cast'
import { director } from './director'
import { sleep } from './toolkit/browser'
import type { VideoConfig } from './toolkit/types'

const APP = 'http://localhost:3000'
const STUDIO = 'http://localhost:3999'

/** The paper menu photo the setup scene takes, then uploads. */
const PAPER_MENU = path.join(os.tmpdir(), 'product-video-paper-menu.jpg')

/** Where the printed QR code on screen leads, if a viewer scans it. */
const QR_TARGET =
  siteConfig.url + tableMenuPath(DEMO_TABLE.restaurantSlug, DEMO_TABLE.code)

/** Set at sign-in from the setup script, for dashboard and menu URLs. */
let restaurantId = ''
let tableCode = ''
const dash = (page: string) => `${APP}/app/${restaurantId}/${page}`

/** Waits until a desk or phone page shows `text` and no skeleton or spinner. */
const ready = (text: string) =>
  `!document.querySelector('[aria-busy="true"], [data-slot=skeleton], .animate-spin') && document.body.innerText.includes(${JSON.stringify(text)})`

export default {
  baseUrl: STUDIO,
  viewport: { width: 1440, height: 810 },
  // 1.5x renders at 2160 x 1215, still sharp at 1080p and lighter to capture
  pixelRatio: 1.5,
  output: {
    dir: '../../public/video',
    name: 'grubbitt-tour',
    width: 1920,
    height: 1080,
    formats: ['mp4', 'webm'],
    posterAt: 4.6
  },
  theme: {
    background: '#f8f4ee',
    text: '#15110e',
    accent: '#d83f01',
    font: '-apple-system, system-ui, sans-serif',
    colorScheme: 'light'
  },
  pace: 1,
  fadeMs: 700,
  restSeconds: 25,
  busy: '[aria-busy="true"]',

  serve: {
    port: 3999,
    dir: 'studio',
    routes: {
      '/qr.svg': () =>
        renderToStaticMarkup(
          createElement(QRCodeSVG, {
            value: QR_TARGET,
            size: 256,
            fgColor: '#15110e',
            marginSize: 0
          })
        ).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
    }
  },

  async signIn({ page }) {
    const result = spawnSync(
      'bun',
      [
        '--conditions=react-server',
        path.join(import.meta.dirname, 'prepare.ts')
      ],
      { encoding: 'utf8' }
    )
    if (result.status !== 0)
      throw new Error(`The video setup script failed: ${result.stderr.trim()}`)
    const prepared = JSON.parse(result.stdout.trim().split('\n').at(-1) ?? '{}')
    restaurantId = prepared.restaurantId
    tableCode = prepared.tableCode
    // Start every take as a first-time guest: no remembered name, cart or orders
    await page.send('Storage.clearDataForOrigin', {
      origin: APP,
      storageTypes: 'all'
    })
    await page.send('Network.enable')
    await page.setCookies([{ ...prepared.cookie, url: APP }])
    await page.allowFraming(APP)
  },

  audio: { music: 'audio/music.mp3', musicVolume: 0.2 },

  scenes: [
    {
      key: 'opening',
      path: '/?opening#intro',
      cursor: false,
      fadeIn: false,
      fadeOut: false,
      lines: [
        {
          key: 'intro',
          voiceover: 'audio/intro.mp3',
          narration:
            'This is Grubbitt. Guests order from their table, and your whole team runs service from one place.'
        }
      ],
      act: async (s, page) => {
        await page.eval('studio.intro()')
        await sleep(500)
        s.say('intro')
        await s.said('intro', 300)
        await page.eval(`studio.iris('#f8f4ee', 900)`)
      }
    },

    {
      key: 'guest',
      path: '/?guest#guest',
      setup: async page => {
        await page.eval(
          `studio.load('phone', '${APP}${tableMenuPath(RESTAURANT_SLUG, tableCode)}')`
        )
        await page.eval(`studio.load('desk', '${dash('orders/live')}')`)
        const d = director(null as never, page)
        await d.waitIn('phone', ready('Browse Menu'), 60_000)
        await d.waitIn('desk', ready('Live Orders'), 60_000)
        await d.tidy('phone')
        await d.tidy('desk')
      },
      lines: [
        {
          key: 'scan',
          voiceover: 'audio/scan.mp3',
          narration:
            "A guest scans the code on their table, and your menu opens in their browser. There's no app to download."
        },
        {
          key: 'order',
          voiceover: 'audio/order.mp3',
          narration:
            'They browse dishes with photos, choose their sides, and send the order straight from the table.'
        },
        {
          key: 'live',
          voiceover: 'audio/live.mp3',
          narration:
            "Moments later, it's on your live orders board. Your team moves it from preparing to ready, and the guest follows every step on their phone."
        }
      ],
      act: async (s, page) => {
        const d = director(s, page)
        await d.touch(true)
        d.studio(`chapter('01', 'Scan the Table')`)
        s.say('scan')
        await d.studio(
          `move('phone', { x: 900, y: 430, s: 0.74, r: -5 }, 1300, 'out')`
        )
        await d.studio('scan()')
        const banner = await d.studio<{ x: number; y: number }>('bannerPoint()')
        await s.move(banner.x, banner.y, 600)
        await s.click()
        await d.studio('openApp()')
        d.studio(`move('tent', { x: -260, y: 470, r: -14, o: 0 }, 1100)`)
        await d.studio(`move('phone', { x: 720, y: 418, s: 0.8, r: 0 }, 1100)`)
        await d.tap('phone', { text: 'Browse Menu', selector: 'button, a' })
        await d.waitIn('phone', ready('Starters'))

        await s.said('scan', 250)
        d.studio(`chapter('02', 'Order From the Phone')`)
        s.say('order')
        await d.tap('phone', { text: 'Add', near: 'Halloumi Fries' })
        await sleep(500)
        await d.tap('phone', { text: 'Mains', selector: 'button' })
        await sleep(900)
        await d.tap('phone', { text: 'Add', near: 'Cheese and Onion Pie' })
        await d.waitIn('phone', `document.querySelector('[role=dialog]')`)
        await sleep(500)
        await d.tap('phone', { text: 'Chips' })
        await sleep(400)
        await d.tap('phone', { text: 'Add to cart' })
        await sleep(700)
        await d.tap('phone', { text: 'Place Order', selector: 'button' })
        await d.waitIn('phone', ready('Checkout'))
        await d.tap('phone', { selector: 'input[name=customerName]' })
        await d.type(GUEST.name)
        await d.tap('phone', { selector: 'input[name=customerPhone]' }, 450)
        await d.type(GUEST.phone, 45)
        await sleep(300)
        await d.tap('phone', { text: 'Confirm Order' })
        await d.waitIn('phone', ready('Order Placed'))
        await sleep(1200)
        await d.tap('phone', { text: 'Back to Menu' })
        await sleep(500)
        await d.tap('phone', {
          text: 'Orders',
          selector: 'button, a',
          contains: true
        })
        await d.waitIn(
          'phone',
          `document.body.innerText.includes('Order received')`
        )

        d.studio(`chapter('03', 'Track It Live')`)
        s.say('live')
        await d.touch(false)
        d.studio(`move('phone', { x: 245, y: 420, s: 0.72 }, 1100)`)
        await d.studio(`move('desk', { x: 905, y: 420, s: 0.8 }, 1100, 'out')`)
        await d.refresh('desk')
        const card = await d.locate('desk', {
          text: 'Prepare',
          near: GUEST.name
        })
        await d.studio(
          `ring('desk', ${JSON.stringify(card.card)}, 'New Order')`
        )
        await s.move(card.x, card.y, 900)
        await sleep(300)
        await s.click()
        await d.studio('clearRings()')
        await d.refresh('phone')
        await d.waitIn(
          'phone',
          `document.body.innerText.includes('Preparing your meal')`
        )
        await sleep(600)
        await d.tap('desk', { text: 'Mark Ready', near: GUEST.name }, 900)
        await sleep(500)
        await d.refresh('phone')
        await d.waitIn(
          'phone',
          `document.body.innerText.includes('Ready for pickup')`
        )
        // Scroll the board until the guest's card, now under Ready, sits in view
        const below = await d.inFrame<number>(
          'desk',
          `[...document.querySelectorAll('span, p, div')].find(e => e.children.length === 0 && e.textContent.trim() === ${JSON.stringify(GUEST.name)}).getBoundingClientRect().top`
        )
        await d.scrollIn('desk', below - 330, 1300)
        const done = await d.locate('desk', {
          text: 'Complete',
          near: GUEST.name
        })
        await d.studio(`ring('desk', ${JSON.stringify(done.card)}, 'Ready')`)
        await sleep(1200)
      }
    },

    {
      key: 'menu',
      path: '/?menu#desk',
      setup: async page => {
        await page.eval(`studio.load('desk', '${dash('menu')}')`)
        const d = director(null as never, page)
        await d.waitIn('desk', ready('Cheese and Onion Pie'), 60_000)
        await d.tidy('desk')
      },
      lines: [
        {
          key: 'menu',
          voiceover: 'audio/menu.mp3',
          narration:
            'Update dishes, prices, and availability anytime, and let AI design a menu theme that matches your brand.'
        }
      ],
      act: async (s, page) => {
        const d = director(s, page)
        d.studio(`chapter('04', 'Manage Your Menu')`)
        s.say('menu')
        await d.point('desk', { text: '£14.50' }, 900)
        await sleep(400)
        await d.point('desk', { text: 'Yes', near: 'Halloumi Fries' }, 600)
        await sleep(300)
        await d.scrollIn('desk', 300, 700, '[data-sidebar=content]')
        await d.tap('desk', { text: 'Menu Appearance', exact: true }, 800)
        await d.waitIn('desk', ready('Generate with AI'))
        await d.tidy('desk')
        await d.tap('desk', { selector: 'textarea' }, 700)
        await d.type(
          'A leafy garden bistro with sage greens and warm cream',
          32
        )
        const generate = await d.point('desk', { text: 'Generate theme' }, 600)
        await d.studio(`ring('desk', ${JSON.stringify(generate.box)}, 'AI')`)
        await sleep(1600)
      }
    },

    {
      key: 'bill',
      path: '/?bill#desk',
      setup: async page => {
        await page.eval(`studio.load('desk', '${dash('live-sessions')}')`)
        const d = director(null as never, page)
        await d.waitIn('desk', ready('Table 4'), 60_000)
        await d.tidy('desk')
      },
      lines: [
        {
          key: 'bill',
          voiceover: 'audio/bill.mp3',
          narration:
            "When the table's done, close the session. Grubbitt turns their orders into one invoice, works out the tax, and records the payment."
        }
      ],
      act: async (s, page) => {
        const d = director(s, page)
        d.studio(`chapter('05', 'Bill the Table')`)
        await d.tap('desk', { text: 'Table 4', exact: true }, 900)
        await d.waitIn('desk', ready('Close Session'))
        await d.tidy('desk')
        s.say('bill')
        await d.tap('desk', { text: 'Complete', near: GUEST.name }, 800)
        await sleep(900)
        await d.tap('desk', { text: 'Close Session' }, 700)
        await d.waitIn('desk', ready('Close this Session?'))
        await sleep(900)
        await d.tap('desk', { text: 'Close & Invoice' }, 800)
        await d.waitIn('desk', ready('Record Payment'), 20_000)
        await d.tidy('desk')
        await sleep(800)
        await d.tap('desk', { text: 'Record Payment' }, 800)
        await d.waitIn('desk', ready('Save payment'))
        await sleep(600)
        await d.tap('desk', { selector: '#pay-method' }, 600)
        await sleep(300)
        await d.tap('desk', { text: 'Card', selector: '[role=option]' }, 500)
        await sleep(400)
        await d.tap('desk', { text: 'Save payment', selector: 'button' }, 700)
        await sleep(1200)
      }
    },

    {
      key: 'insights',
      path: '/?insights#desk',
      setup: async page => {
        await page.eval(`studio.load('desk', '${dash('dashboard')}')`)
        const d = director(null as never, page)
        await d.waitIn('desk', ready('Revenue'), 60_000)
        await d.tidy('desk')
      },
      lines: [
        {
          key: 'insights',
          voiceover: 'audio/insights.mp3',
          narration:
            'Your dashboard shows revenue and orders at a glance, and reports break sales down by dish, tax, payment, and table.'
        }
      ],
      act: async (s, page) => {
        const d = director(s, page)
        d.studio(`chapter('06', 'Read the Numbers')`)
        s.say('insights')
        d.studio(`camera({ x: 620, y: 380, s: 1.12 }, 3200)`)
        const chart = await d.locate('desk', {
          text: 'Completed-order revenue over time'
        })
        for (const dx of [40, 160, 280, 400]) {
          await s.move(chart.x - 80 + dx, chart.y + 150, 700)
        }
        await d.studio(`camera({ x: 720, y: 405, s: 1 }, 900)`)
        await d.tap('desk', { text: 'Reports', exact: true }, 800)
        await d.waitIn('desk', ready('Net sales'))
        await d.tidy('desk')
        for (const tab of ['Items', 'Taxes', 'Payments', 'Tables']) {
          await d.tap('desk', { text: tab, selector: '[role=tab]' }, 550)
          await sleep(650)
        }
      }
    },

    {
      key: 'setup',
      path: '/?setup#desk',
      setup: async page => {
        await page.eval(`studio.load('desk', '${APP}/app/new')`)
        const d = director(null as never, page)
        await d.waitIn('desk', ready('Onboard New Outlet'), 60_000)
        await d.tidy('desk')
        // Fill the details step off camera; the scene opens on the menu import
        const fields: Record<string, string> = {
          name: 'Leaf & Ladle',
          phone: '+91 98765 43210',
          addressLine1: '12 Residency Road',
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560025',
          gstin: '29ABCDE1234F1Z5',
          pan: 'ABCDE1234F'
        }
        for (const [field, value] of Object.entries(fields)) {
          await page.frameEval(
            'desk',
            `document.querySelector('[name=${field}]').focus(), true`
          )
          await page.send('Input.insertText', { text: value })
        }
        await page.frameEval(
          'desk',
          `[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Continue').click(), true`
        )
        await d.waitIn('desk', ready('Click to upload'), 20_000)
        // Photograph the paper menu for the upload
        await page.eval(`studio.set('paper', { x: 720, y: 405, s: 1, r: 0 })`)
        await sleep(300)
        const shot = await page.send<{ data: string }>(
          'Page.captureScreenshot',
          {
            format: 'jpeg',
            quality: 88,
            clip: { x: 510, y: 125, width: 420, height: 560, scale: 1.5 }
          }
        )
        writeFileSync(PAPER_MENU, Buffer.from(shot.data, 'base64'))
        await page.eval(
          `studio.set('paper', { x: -400, y: 640, s: 0.9, r: -16 })`
        )
      },
      lines: [
        {
          key: 'setup',
          voiceover: 'audio/setup.mp3',
          narration:
            'To get started, upload photos of your paper menu, and AI turns them into dishes and prices you can review.'
        }
      ],
      act: async (s, page) => {
        const d = director(s, page)
        d.studio(`chapter('07', 'Import Your Menu')`)
        s.say('setup')
        await d.studio(
          `move('paper', { x: 300, y: 430, s: 0.9, r: -6 }, 1100, 'out')`
        )
        await sleep(700)
        const drop = await d.locate('desk', { text: 'Click to upload' })
        await d.studio(
          `move('paper', { x: ${drop.x}, y: ${drop.y}, s: 0.25, r: 4, o: 0 }, 900)`
        )
        await setUploadFile(page)
        await d.waitIn('desk', ready('Page 1'))
        await sleep(700)
        await d.point('desk', { text: 'Extract items' }, 900)
        const button = await d.locate('desk', { text: 'Extract items' })
        await d.studio(`ring('desk', ${JSON.stringify(button.box)}, 'AI')`)
        await sleep(1400)
      }
    },

    {
      key: 'closing',
      path: '/?closing#closing',
      cursor: false,
      fadeIn: false,
      fadeOut: false,
      lines: [
        {
          key: 'outro',
          voiceover: 'audio/outro.mp3',
          narration: 'Grubbitt. Set up your menu and start taking orders today.'
        }
      ],
      act: async (s, page) => {
        await sleep(300)
        await page.eval(`studio.iris('#15110e', 900)`)
        await page.eval('studio.outro()')
        page.eval('studio.clearIris(500)')
        await sleep(1300)
        s.say('outro')
        await s.said('outro', 2600)
      }
    }
  ]
} satisfies VideoConfig

/** Puts the photographed paper menu into the desk's upload field. */
async function setUploadFile(page: import('./toolkit/browser').Browser) {
  const { frameTree } = await page.send<{
    frameTree: { childFrames?: Array<{ frame: { id: string; name?: string } }> }
  }>('Page.getFrameTree')
  const frame = frameTree.childFrames?.find(f => f.frame.name === 'desk')?.frame
  if (!frame)
    throw new Error(
      'The desk frame is missing, so the menu photo cannot upload.'
    )
  const { executionContextId } = await page.send<{
    executionContextId: number
  }>('Page.createIsolatedWorld', {
    frameId: frame.id,
    worldName: 'product-video-upload'
  })
  const { result } = await page.send<{ result: { objectId?: string } }>(
    'Runtime.evaluate',
    {
      expression: 'document.querySelector("#menu-upload")',
      contextId: executionContextId
    }
  )
  if (!result.objectId) throw new Error('The menu upload field is missing.')
  await page.send('DOM.setFileInputFiles', {
    files: [PAPER_MENU],
    objectId: result.objectId
  })
}
