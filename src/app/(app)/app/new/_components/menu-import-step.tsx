'use client'

import { ImagePlus, Loader2, Trash2, UploadCloud, Wand2 } from 'lucide-react'
import Image from 'next/image'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '~/components/ui/button'

export function MenuImportStep({
  images,
  previews,
  isExtracting,
  onFileChange,
  removeImage,
  onExtract,
  onBack,
  onSkip
}: {
  images: File[]
  previews: string[]
  isExtracting: boolean
  onFileChange: (
    e:
      | React.ChangeEvent<HTMLInputElement>
      | { target: { files: FileList | File[] } }
  ) => void
  removeImage: (idx: number) => void
  onExtract: () => void
  onBack: () => void
  onSkip: () => void
}) {
  const [isDragging, setIsDragging] = useState(false)

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      e.stopPropagation()
      setIsDragging(false)
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        onFileChange({ target: { files: e.dataTransfer.files } })
      }
    },
    [onFileChange]
  )

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (e.clipboardData && e.clipboardData.files.length > 0) {
        const imageFiles = Array.from(e.clipboardData.files).filter(file =>
          file.type.startsWith('image/')
        )
        if (imageFiles.length > 0) {
          onFileChange({ target: { files: imageFiles } })
        }
      }
    }
    document.addEventListener('paste', handlePaste)
    return () => document.removeEventListener('paste', handlePaste)
  }, [onFileChange])

  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex-1">
        {previews.length === 0 ? (
          <label
            htmlFor="menu-upload"
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`flex min-h-80 w-full cursor-pointer flex-col items-center justify-center rounded-lg border-[1.5px] border-dashed transition-all ${
              isDragging
                ? 'border-ring bg-muted/80 scale-[1.01]'
                : 'border-border bg-background hover:border-ring/50 hover:bg-muted/40'
            }`}
          >
            <div className="bg-muted border-border mb-4 rounded-full border p-4">
              <UploadCloud
                className={`h-8 w-8 ${isDragging ? 'text-foreground' : 'text-muted-foreground'}`}
              />
            </div>
            <div className="space-y-1 px-4 text-center">
              <p className="text-foreground text-sm font-semibold">
                Click to upload or drag and drop
              </p>
              <p className="text-muted-foreground text-sm">
                Supports JPG, PNG (Max 10MB)
              </p>
            </div>

            <div className="text-muted-foreground border-border bg-muted/80 mt-6 flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs">
              <span>You can also press</span>
              <div className="flex items-center gap-1">
                <kbd className="bg-background text-foreground border-border rounded border px-1.5 py-0.5 font-sans text-xs shadow-xs">
                  Cmd
                </kbd>
                <span className="text-muted-foreground/60">+</span>
                <kbd className="bg-background text-foreground border-border rounded border px-1.5 py-0.5 font-sans text-xs shadow-xs">
                  V
                </kbd>
              </div>
              <span>to paste</span>
            </div>
          </label>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {previews.map((src, idx) => (
              <div
                key={src}
                className="bg-muted group border-border relative aspect-3/4 overflow-hidden rounded-lg border"
              >
                <Image
                  src={src}
                  alt={`Menu page ${idx + 1}`}
                  fill
                  className="object-cover transition-transform duration-300 group-hover:scale-105"
                  unoptimized
                />
                <div className="bg-foreground/0 group-hover:bg-foreground/10 absolute inset-0 transition-colors duration-200" />

                <button
                  type="button"
                  onClick={() => removeImage(idx)}
                  className="bg-background/90 text-muted-foreground hover:bg-background hover:text-destructive absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full opacity-0 shadow-sm backdrop-blur-sm transition-all group-hover:opacity-100"
                  aria-label="Remove image"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>

                <div className="text-background bg-foreground/60 absolute bottom-2 left-2 rounded px-1.5 py-0.5 text-[11px] font-medium backdrop-blur-sm">
                  Page {idx + 1}
                </div>
              </div>
            ))}

            <label
              htmlFor="menu-upload"
              className="text-muted-foreground border-border bg-muted/40 hover:border-ring/50 hover:bg-muted hover:text-foreground flex aspect-3/4 cursor-pointer flex-col items-center justify-center rounded-lg border-[1.5px] border-dashed transition-colors"
            >
              <ImagePlus className="mb-2 h-5 w-5" />
              <span className="text-sm">Add more</span>
            </label>
          </div>
        )}

        <input
          type="file"
          accept="image/png, image/jpeg, image/jpg"
          multiple
          className="hidden"
          id="menu-upload"
          onChange={onFileChange}
        />
      </div>

      <div className="border-border mt-8 flex flex-col-reverse items-center justify-between gap-3 border-t pt-5 sm:flex-row">
        <Button variant="outline" type="button" onClick={onBack}>
          Back
        </Button>

        <div className="flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
          <Button variant="ghost" type="button" onClick={onSkip}>
            Skip & setup manually
          </Button>

          <Button
            type="button"
            onClick={onExtract}
            disabled={isExtracting || images.length === 0}
          >
            {isExtracting ? (
              <>
                <Loader2 className="animate-spin" />
                Processing menu...
              </>
            ) : (
              <>
                <Wand2 />
                Extract Items
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}
