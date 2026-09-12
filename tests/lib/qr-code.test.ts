import { afterEach, describe, expect, test } from 'bun:test'
import {
  QR_CODE_LOGO_RATIO,
  QR_CODE_LOGO_SIZE,
  QR_CODE_SIZE
} from '~/lib/constants'
import { qrCodeImageSettings, qrSvgWithEmbeddedImages } from '~/lib/qr-code'
import { siteConfig } from '~/lib/siteConfig'

const XLINK_NS = 'http://www.w3.org/1999/xlink'
const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
})

function stubFetch(impl: () => Promise<Response>) {
  globalThis.fetch = impl as unknown as typeof fetch
}

describe('table QR logo', () => {
  test('embeds the site mark in the center under high error correction', () => {
    expect(qrCodeImageSettings.src).toBe(siteConfig.logoEmail)
    expect(qrCodeImageSettings.excavate).toBe(true)
    expect(qrCodeImageSettings.width).toBe(QR_CODE_LOGO_SIZE)
    expect(qrCodeImageSettings.height).toBe(QR_CODE_LOGO_SIZE)
    expect(qrCodeImageSettings.width).toBe(qrCodeImageSettings.height)
    expect(qrCodeImageSettings.width / QR_CODE_SIZE).toBe(QR_CODE_LOGO_RATIO)
    expect(qrCodeImageSettings.width / QR_CODE_SIZE).toBeLessThan(0.3)
  })
})

describe('qrSvgWithEmbeddedImages', () => {
  test('inlines remote hrefs as data URLs without mutating the original', async () => {
    stubFetch(async () => pngResponse())

    const original = makeSvg([makeImage('/logo-email.png')])
    const branded = await qrSvgWithEmbeddedImages(original)
    const [embedded] = imageNodes(branded)
    const [source] = imageNodes(original)

    expect(embedded?.getAttribute('href')).toBe(pngDataUrl)
    expect(source?.getAttribute('href')).toBe('/logo-email.png')
    expect(branded.getAttribute('xmlns')).toBe('http://www.w3.org/2000/svg')
  })

  test('inlines xlink:href and removes the namespaced attribute', async () => {
    stubFetch(async () => pngResponse())

    const branded = await qrSvgWithEmbeddedImages(
      makeSvg([makeImage(null, '/logo-email.png')])
    )
    const [embedded] = imageNodes(branded)

    expect(embedded?.getAttribute('href')).toBe(pngDataUrl)
    expect(embedded?.getAttributeNS(XLINK_NS, 'href')).toBeNull()
  })

  test('skips data URL images and does not fetch', async () => {
    let fetched = false
    stubFetch(async () => {
      fetched = true
      return pngResponse()
    })

    const dataUrl = 'data:image/png;base64,abc'
    const branded = await qrSvgWithEmbeddedImages(makeSvg([makeImage(dataUrl)]))

    expect(imageNodes(branded)[0]?.getAttribute('href')).toBe(dataUrl)
    expect(fetched).toBe(false)
  })

  test('throws when the logo cannot be loaded', async () => {
    stubFetch(async () => new Response(null, { status: 404 }))

    await expect(
      qrSvgWithEmbeddedImages(makeSvg([makeImage('/logo-email.png')]))
    ).rejects.toThrow('The QR logo could not be loaded.')
  })
})

const PNG_BYTES = Uint8Array.of(0x89, 0x50, 0x4e, 0x47)
const pngDataUrl = `data:image/png;base64,${btoa(String.fromCharCode(...PNG_BYTES))}`

function pngResponse() {
  return new Response(PNG_BYTES, {
    status: 200,
    headers: { 'content-type': 'image/png' }
  })
}

type FakeImage = {
  getAttribute: (name: string) => string | null
  getAttributeNS: (ns: string, name: string) => string | null
  setAttribute: (name: string, value: string) => void
  removeAttributeNS: (ns: string, name: string) => void
}

function makeImage(
  href: string | null,
  xlinkHref: string | null = null
): FakeImage {
  const state = { href, xlinkHref }
  return {
    getAttribute: name => (name === 'href' ? state.href : null),
    getAttributeNS: (ns, name) =>
      ns === XLINK_NS && name === 'href' ? state.xlinkHref : null,
    setAttribute: (name, value) => {
      if (name === 'href') state.href = value
    },
    removeAttributeNS: (ns, name) => {
      if (ns === XLINK_NS && name === 'href') state.xlinkHref = null
    }
  }
}

function makeSvg(images: FakeImage[]): SVGSVGElement {
  const attributes: Record<string, string> = {}
  return {
    cloneNode: () =>
      makeSvg(
        images.map(image =>
          makeImage(
            image.getAttribute('href'),
            image.getAttributeNS(XLINK_NS, 'href')
          )
        )
      ),
    setAttribute: (name: string, value: string) => {
      attributes[name] = value
    },
    getAttribute: (name: string) => attributes[name] ?? null,
    querySelectorAll: () => images
  } as unknown as SVGSVGElement
}

function imageNodes(svg: SVGSVGElement) {
  return Array.from(svg.querySelectorAll('image')) as unknown as FakeImage[]
}
