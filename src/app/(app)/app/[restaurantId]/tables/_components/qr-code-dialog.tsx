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
import { toastSuccessMessage } from '~/lib/toast-message'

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
  table: { slug: string; name: string }
  children: React.ReactNode
}

export function QRCodeDialog({
  restaurant,
  table,
  children
}: QRCodeDialogProps) {
  const qrRef = useRef<SVGSVGElement>(null)
  const [copied, setCopied] = useState(false)

  if (!restaurant) return <>{children}</>

  const menuUrl = `${window.location.origin}/m/${encodeURIComponent(restaurant.slug)}/${encodeURIComponent(table.slug)}`

  const handleCopy = async () => {
    await navigator.clipboard.writeText(menuUrl)
    toastSuccessMessage('Link copied')
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const downloadQRCode = () => {
    const svg = qrRef.current
    if (!svg) return

    const svgData = new XMLSerializer().serializeToString(svg)
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    const img = new Image()

    img.onload = () => {
      canvas.width = 1000
      canvas.height = 1000
      ctx?.drawImage(img, 0, 0, 1000, 1000)
      const pngFile = canvas.toDataURL('image/png')
      const downloadLink = document.createElement('a')
      downloadLink.download = `${restaurant.slug}-${table.slug}-qr.png`
      downloadLink.href = pngFile
      downloadLink.click()
    }

    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgData)}`
  }

  // The print document is built with DOM APIs and textContent. Restaurant and
  // table names are staff-editable, so interpolating them into HTML would run
  // their markup in the dashboard origin.
  const printQRCode = () => {
    const svg = qrRef.current
    if (!svg) return

    const iframe = document.createElement('iframe')
    iframe.style.display = 'none'
    document.body.appendChild(iframe)

    const iframeWindow = iframe.contentWindow
    const iframeDoc = iframeWindow?.document

    if (!iframeWindow || !iframeDoc) {
      document.body.removeChild(iframe)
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
    qrWrapper.appendChild(iframeDoc.importNode(svg, true))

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
              size={200}
              level="H"
              includeMargin={false}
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
