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
    <div className="mx-auto mt-8 flex h-full w-full max-w-4xl flex-col">
      <div className="flex-1">
        {previews.length === 0 ? (
          <label
            htmlFor="menu-upload"
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`flex min-h-[400px] w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-[1.5px] border-dashed transition-all ${
              isDragging
                ? 'border-ring bg-muted/80 scale-[1.01]'
                : 'border-border bg-background hover:border-ring/50 hover:bg-muted/40'
            } `}
          >
            <div className="bg-muted border-border mb-5 rounded-full border p-4 shadow-sm">
              <UploadCloud
                className={`h-8 w-8 ${isDragging ? 'text-foreground' : 'text-muted-foreground'}`}
              />
            </div>
            <div className="space-y-2 px-4 text-center">
              <p className="text-foreground text-[17px] font-semibold">
                Click to upload or drag and drop
              </p>
              <p className="text-muted-foreground text-[15px]">
                Supports JPG, PNG (Max 10MB)
              </p>
            </div>

            <div className="text-muted-foreground border-border bg-muted/80 mt-8 flex items-center gap-2.5 rounded-xl border px-4 py-2 text-[13px] font-medium">
              <span>You can also press</span>
              <div className="flex items-center gap-1">
                <kbd className="bg-background text-foreground border-border rounded-md border px-2 py-1 font-sans text-xs shadow-sm">
                  Cmd
                </kbd>
                <span className="text-muted-foreground/60">+</span>
                <kbd className="bg-background text-foreground border-border rounded-md border px-2 py-1 font-sans text-xs shadow-sm">
                  V
                </kbd>
              </div>
              <span>to paste</span>
            </div>
          </label>
        ) : (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
            {previews.map((src, idx) => (
              <div
                key={src}
                className="bg-muted group border-border relative aspect-3/4 overflow-hidden rounded-xl border shadow-sm"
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
                  className="bg-background/90 text-muted-foreground hover:bg-background hover:text-destructive absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full opacity-0 shadow-sm backdrop-blur-md transition-all group-hover:opacity-100 active:scale-95"
                  aria-label="Remove image"
                >
                  <Trash2 className="h-4 w-4" />
                </button>

                <div className="text-background bg-foreground/60 absolute bottom-3 left-3 rounded-md px-2 py-1 text-[11px] font-medium shadow-sm backdrop-blur-md">
                  Page {idx + 1}
                </div>
              </div>
            ))}

            <label
              htmlFor="menu-upload"
              className="text-muted-foreground border-border bg-muted/40 hover:border-ring/50 hover:bg-muted hover:text-foreground flex aspect-3/4 cursor-pointer flex-col items-center justify-center rounded-xl border-[1.5px] border-dashed transition-colors active:scale-[0.98]"
            >
              <ImagePlus className="mb-3 h-6 w-6 opacity-80" />
              <span className="text-sm font-medium">Add more</span>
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

      <div className="border-border mt-12 flex flex-col-reverse items-center justify-between gap-4 border-t pt-6 sm:flex-row">
        <Button
          variant="outline"
          type="button"
          onClick={onBack}
          className="h-11 w-full rounded-xl px-6 text-[14px] font-semibold shadow-sm sm:w-auto"
        >
          Back
        </Button>

        <div className="flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
          <Button
            variant="ghost"
            type="button"
            onClick={onSkip}
            className="text-muted-foreground h-11 w-full rounded-xl px-4 text-[14px] font-semibold sm:w-auto"
          >
            Skip & setup manually
          </Button>

          <Button
            type="button"
            onClick={onExtract}
            disabled={isExtracting || images.length === 0}
            className="h-11 w-full rounded-xl px-8 text-[14px] font-semibold shadow-sm sm:w-auto"
          >
            {isExtracting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Processing menu...
              </>
            ) : (
              <>
                <Wand2 className="mr-2 h-4 w-4" />
                Extract Items
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}
