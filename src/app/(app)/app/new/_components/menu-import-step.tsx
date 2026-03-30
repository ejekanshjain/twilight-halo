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

  // Drag & Drop Handlers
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

  // Global Paste Handler (Cmd+V / Ctrl+V)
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
      {/* Main Upload / Gallery Area */}
      <div className="flex-1">
        {previews.length === 0 ? (
          // Empty State Dropzone - Made wider and cleaner to match the parent layout
          <label
            htmlFor="menu-upload"
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`flex min-h-[400px] w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-[1.5px] border-dashed transition-all ${
              isDragging
                ? 'scale-[1.01] border-gray-900 bg-gray-50/80'
                : 'border-gray-300 bg-white hover:border-gray-400 hover:bg-gray-50/50'
            } `}
          >
            <div className="mb-5 rounded-full border border-gray-100 bg-gray-50 p-4 shadow-sm">
              <UploadCloud
                className={`h-8 w-8 ${isDragging ? 'text-gray-900' : 'text-gray-500'}`}
              />
            </div>
            <div className="space-y-2 px-4 text-center">
              <p className="text-[17px] font-semibold text-gray-900">
                Click to upload or drag and drop
              </p>
              <p className="text-[15px] text-gray-500">
                Supports JPG, PNG (Max 10MB)
              </p>
            </div>

            {/* Elegant paste hint */}
            <div className="mt-8 flex items-center gap-2.5 rounded-xl border border-gray-100/80 bg-gray-50/80 px-4 py-2 text-[13px] font-medium text-gray-400">
              <span>You can also press</span>
              <div className="flex items-center gap-1">
                <kbd className="rounded-md border border-gray-200 bg-white px-2 py-1 font-sans text-xs text-gray-600 shadow-sm">
                  Cmd
                </kbd>
                <span className="text-gray-300">+</span>
                <kbd className="rounded-md border border-gray-200 bg-white px-2 py-1 font-sans text-xs text-gray-600 shadow-sm">
                  V
                </kbd>
              </div>
              <span>to paste</span>
            </div>
          </label>
        ) : (
          // Filled State Gallery Grid
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
            {previews.map((src, idx) => (
              <div
                key={src}
                className="group relative aspect-3/4 overflow-hidden rounded-xl border border-gray-200 bg-gray-100 shadow-sm"
              >
                <Image
                  src={src}
                  alt={`Menu page ${idx + 1}`}
                  fill
                  className="object-cover transition-transform duration-300 group-hover:scale-105"
                  unoptimized
                />
                <div className="absolute inset-0 bg-black/0 transition-colors duration-200 group-hover:bg-black/10" />

                <button
                  type="button"
                  onClick={() => removeImage(idx)}
                  className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-gray-600 opacity-0 shadow-sm backdrop-blur-md transition-all group-hover:opacity-100 hover:bg-white hover:text-red-600 active:scale-95"
                  aria-label="Remove image"
                >
                  <Trash2 className="h-4 w-4" />
                </button>

                <div className="absolute bottom-3 left-3 rounded-md bg-black/60 px-2 py-1 text-[11px] font-medium text-white shadow-sm backdrop-blur-md">
                  Page {idx + 1}
                </div>
              </div>
            ))}

            {/* "Add More" Tile */}
            <label
              htmlFor="menu-upload"
              className="flex aspect-3/4 cursor-pointer flex-col items-center justify-center rounded-xl border-[1.5px] border-dashed border-gray-300 bg-gray-50/50 text-gray-500 transition-colors hover:border-gray-400 hover:bg-gray-100 hover:text-gray-700 active:scale-[0.98]"
            >
              <ImagePlus className="mb-3 h-6 w-6 opacity-80" />
              <span className="text-sm font-medium">Add more</span>
            </label>
          </div>
        )}

        {/* Hidden File Input */}
        <input
          type="file"
          accept="image/png, image/jpeg, image/jpg"
          multiple
          className="hidden"
          id="menu-upload"
          onChange={onFileChange}
        />
      </div>

      {/* Clean Bottom Navigation Bar */}
      <div className="mt-12 flex flex-col-reverse items-center justify-between gap-4 border-t border-gray-100 pt-6 sm:flex-row">
        <Button
          variant="outline"
          type="button"
          onClick={onBack}
          className="h-11 w-full rounded-xl border-gray-200 px-6 text-[14px] font-semibold text-gray-700 shadow-sm transition-colors hover:bg-gray-50 hover:text-gray-900 sm:w-auto"
        >
          Back
        </Button>

        <div className="flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
          <Button
            variant="ghost"
            type="button"
            onClick={onSkip}
            className="h-11 w-full rounded-xl px-4 text-[14px] font-semibold text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 sm:w-auto"
          >
            Skip & setup manually
          </Button>

          <Button
            type="button"
            onClick={onExtract}
            disabled={isExtracting || images.length === 0}
            className="h-11 w-full rounded-xl bg-gray-900 px-8 text-[14px] font-semibold text-white shadow-sm transition-all hover:bg-gray-800 disabled:bg-gray-100 disabled:text-gray-400 sm:w-auto"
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
