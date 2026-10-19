/**
 * Prints the product guide and brochure pages to the PDFs that the marketing
 * site links to.
 *
 * Start the app first, then run `bun run pdfs`. Pass another address as the
 * first argument to print from a different server.
 */
import { writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { siteConfig } from '~/lib/siteConfig'
import { Browser } from '~/video/toolkit/browser'

const baseUrl = process.argv[2] ?? 'http://localhost:3000'
const documents = [
  { page: '/product-guide', file: siteConfig.marketing.productGuide },
  { page: '/brochure', file: siteConfig.marketing.brochure }
]

for (const { page } of documents) {
  const response = await fetch(new URL(page, baseUrl)).catch(() => null)
  if (!response?.ok) {
    console.error(
      `Could not open ${new URL(page, baseUrl)}, so no PDF was saved. Start the app with \`bun run dev\` and run the command again.`
    )
    process.exit(1)
  }
}

const browser = await Browser.launch({
  // A4 at 96 CSS pixels per inch
  viewport: { width: 794, height: 1123 },
  pixelRatio: 2,
  profileDir: path.join(os.tmpdir(), 'print-pdfs-profile')
})
try {
  await browser.colorScheme('light')
  for (const { page, file } of documents) {
    await browser.goto(new URL(page, baseUrl).toString())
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
    const outFile = path.join('public', file.href)
    await writeFile(outFile, Buffer.from(data, 'base64'))
    console.log(`Saved the ${file.label.toLowerCase()} to ${outFile}`)
  }
} finally {
  await browser.close()
}
