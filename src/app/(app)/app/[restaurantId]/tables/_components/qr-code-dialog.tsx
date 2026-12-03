'use client'

import { Check, Copy, Download, Printer, QrCode } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useRef, useState } from 'react'
import { Button } from '~/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '~/components/ui/dialog'
import { Input } from '~/components/ui/input'
import { QR_CODE_DOWNLOAD_SIZE, QR_CODE_SIZE } from '~/lib/constants'
import { qrCodeImageSettings, qrSvgWithEmbeddedImages } from '~/lib/qr-code'
import { tableMenuPath } from '~/lib/table-code'
import { toastErrorMessage, toastSuccessMessage } from '~/lib/toast-message'
import { slugifyName } from '~/lib/validations'

const QR_DOWNLOAD_FAILED = 'The QR code could not be downloaded. Try again.'
const QR_PRINT_FAILED = 'The QR code could not be printed. Try again.'

function pngDataUrlFromSvg(svgData: string, size: number) {
  return new Promise<string>((resolve, reject) => {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      reject(new Error(QR_DOWNLOAD_FAILED))
      return
    }

    const img = new Image()
    img.onload = () => {
      try {
        canvas.width = size
        canvas.height = size
        ctx.drawImage(img, 0, 0, size, size)
        resolve(canvas.toDataURL('image/png'))
      } catch (error) {
        reject(error)
      }
    }
    img.onerror = () => reject(new Error(QR_DOWNLOAD_FAILED))
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgData)}`
  })
}

const PRINT_STYLES = `
  body {
    display: flex; flex-direction: column; align-items: center;
    justify-content: center; height: 100vh; margin: 0; font-family: sans-serif;
  }
  .container { text-align: center; border: 2px solid currentColor; padding: 40px; border-radius: 20px; }
  h1 { margin-bottom: 5px; font-size: 24px; }
  p { margin-top: 0; opacity: 0.7; font-size: 14px; }
  .qr-wrapper { margin: 20px 0; }
  .qr-wrapper svg { width: 400px; height: 400px; }
`

interface QRCodeDialogProps {
  restaurant: { slug: string; name: string } | undefined
  table: { code: string; name: string }
  appOrigin: string
  children: React.ReactNode
}

export function QRCodeDialog({
  restaurant,
  table,
  appOrigin,
  children
}: QRCodeDialogProps) {
  const qrRef = useRef<SVGSVGElement>(null)
  const [copied, setCopied] = useState(false)

  if (!restaurant) return <>{children}</>

  const menuUrl = appOrigin + tableMenuPath(restaurant.slug, table.code)

  const handleCopy = async () => {
    await navigator.clipboard.writeText(menuUrl)
    toastSuccessMessage('Link copied')
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const downloadQRCode = async () => {
    const svg = qrRef.current
    if (!svg) return

    try {
      const branded = await qrSvgWithEmbeddedImages(svg)
      const svgData = new XMLSerializer().serializeToString(branded)
      const pngFile = await pngDataUrlFromSvg(svgData, QR_CODE_DOWNLOAD_SIZE)
      const downloadLink = document.createElement('a')
      downloadLink.download = `${restaurant.slug}-${slugifyName(table.name) || table.code}-qr.png`
      downloadLink.href = pngFile
      downloadLink.click()
    } catch {
      toastErrorMessage(QR_DOWNLOAD_FAILED)
    }
  }

  // The print document is built with DOM APIs and textContent. Restaurant and
  // table names are staff-editable, so interpolating them into HTML would run
  // their markup in the dashboard origin.
  const printQRCode = async () => {
    const svg = qrRef.current
    if (!svg) return

    let branded: SVGSVGElement
    try {
      branded = await qrSvgWithEmbeddedImages(svg)
    } catch {
      toastErrorMessage(QR_PRINT_FAILED)
      return
    }

    const iframe = document.createElement('iframe')
    iframe.style.display = 'none'
    document.body.appendChild(iframe)

    const iframeWindow = iframe.contentWindow
    const iframeDoc = iframeWindow?.document

    if (!iframeWindow || !iframeDoc) {
      document.body.removeChild(iframe)
      toastErrorMessage(QR_PRINT_FAILED)
      return
    }

    iframeDoc.title = `Print QR Code - ${table.name}`

    const style = iframeDoc.createElement('style')
    style.textContent = PRINT_STYLES
    iframeDoc.head.appendChild(style)

    const container = iframeDoc.createElement('div')
    container.className = 'container'

    const restaurantName = iframeDoc.createElement('h1')
    restaurantName.textContent = restaurant.name

    const tableName = iframeDoc.createElement('p')
    tableName.textContent = table.name

    const qrWrapper = iframeDoc.createElement('div')
    qrWrapper.className = 'qr-wrapper'
    // Import the rendered node itself rather than re-parsing serialized markup.
    qrWrapper.appendChild(iframeDoc.importNode(branded, true))

    const hint = iframeDoc.createElement('p')
    hint.textContent = 'Scan to view Menu & Order'

    container.append(restaurantName, tableName, qrWrapper, hint)
    iframeDoc.body.appendChild(container)

    setTimeout(() => {
      iframeWindow.focus()
      iframeWindow.print()

      setTimeout(() => {
        document.body.removeChild(iframe)
      }, 1000)
    }, 100)
  }

  return (
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="text-primary h-5 w-5" />
            Table QR Code
          </DialogTitle>
          <DialogDescription>
            Scan this code to access the digital menu for{' '}
            <strong>{table.name}</strong>.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center justify-center space-y-6 py-6">
          <div className="border-muted bg-background rounded-2xl border-4 p-4 shadow-sm">
            <QRCodeSVG
              ref={qrRef}
              value={menuUrl}
              size={QR_CODE_SIZE}
              level="H"
              includeMargin={false}
              imageSettings={qrCodeImageSettings}
            />
          </div>

          <div className="w-full space-y-2">
            <div className="space-y-1 text-center">
              <p className="text-sm font-medium">{restaurant.name}</p>
              <p className="text-muted-foreground text-xs">{table.name}</p>
            </div>
            <div className="flex items-center gap-2">
              <Input
                readOnly
                value={menuUrl}
                onFocus={e => e.currentTarget.select()}
                className="text-xs"
              />
              <Button
                type="button"
                size="icon"
                variant="outline"
                onClick={handleCopy}
                aria-label="Copy link"
              >
                {copied ? (
                  <Check className="size-4" />
                ) : (
                  <Copy className="size-4" />
                )}
              </Button>
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <Button variant="outline" className="flex-1" onClick={downloadQRCode}>
            <Download className="mr-2 h-4 w-4" />
            Download
          </Button>
          <Button className="flex-1" onClick={printQRCode}>
            <Printer className="mr-2 h-4 w-4" />
            Print
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
