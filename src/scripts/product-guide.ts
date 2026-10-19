/**
 * Prints the product guide page to the PDF that the marketing site links to.
 *
 * Start the app first, then run `bun run product-guide`. Pass another
 * address as the first argument to print from a different server.
 */
import { writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { siteConfig } from '~/lib/siteConfig'
import { Browser } from '~/video/toolkit/browser'

const pageUrl = new URL(
  '/product-guide',
  process.argv[2] ?? 'http://localhost:3000'
)
const outFile = path.join('public', siteConfig.marketing.productGuide.href)

const response = await fetch(pageUrl).catch(() => null)
if (!response?.ok) {
  console.error(
    `Could not open ${pageUrl}, so no PDF was saved. Start the app with \`bun run dev\` and run the command again.`
  )
  process.exit(1)
}

const browser = await Browser.launch({
  // A4 at 96 CSS pixels per inch
  viewport: { width: 794, height: 1123 },
  pixelRatio: 2,
  profileDir: path.join(os.tmpdir(), 'product-guide-profile')
})
try {
  await browser.colorScheme('light')
  await browser.goto(pageUrl.toString())
  // Lazy images below the fold never load in a headless tab, so load them all
  await browser.eval(`Promise.all(Array.from(document.images, image => {
    image.loading = 'eager'
    return image.decode().catch(() => {})
  })).then(() => true)`)
  const { data } = await browser.send<{ data: string }>('Page.printToPDF', {
    printBackground: true,
    preferCSSPageSize: true,
    generateTaggedPDF: true
  })
  await writeFile(outFile, Buffer.from(data, 'base64'))
  console.log(`Saved the product guide to ${outFile}`)
} finally {
  await browser.close()
}
