import { QR_CODE_LOGO_SIZE } from '~/lib/constants'
import { siteConfig } from '~/lib/siteConfig'

/** Center-logo overlay for table QR codes. */
export const qrCodeImageSettings = {
  src: siteConfig.logoEmail,
  height: QR_CODE_LOGO_SIZE,
  width: QR_CODE_LOGO_SIZE,
  excavate: true as const
}

/**
 * Clone a QR SVG with `<image>` hrefs inlined as data URLs.
 * Print iframes are `about:blank`, so relative logo paths do not resolve, and
 * SVG-as-image download cannot fetch `/logo-email.png`.
 */
export async function qrSvgWithEmbeddedImages(svg: SVGSVGElement) {
  const clone = svg.cloneNode(true) as SVGSVGElement
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  const images = Array.from(clone.querySelectorAll('image'))
  await Promise.all(images.map(embedSvgImage))
  return clone
}

async function embedSvgImage(image: SVGImageElement) {
  const href =
    image.getAttribute('href') ??
    image.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
  if (!href || href.startsWith('data:')) return

  const dataUrl = await fetchAsDataUrl(href)
  image.setAttribute('href', dataUrl)
  image.removeAttributeNS('http://www.w3.org/1999/xlink', 'href')
}

async function fetchAsDataUrl(url: string) {
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error('The QR logo could not be loaded.')
  }
  const blob = await res.blob()
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const mime = blob.type || 'image/png'
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return `data:${mime};base64,${btoa(binary)}`
}
