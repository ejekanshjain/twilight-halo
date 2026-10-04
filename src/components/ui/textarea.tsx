'use client'

import * as React from 'react'

import { useFieldControlId } from '~/components/ui/field-context'
import { cn } from '~/lib/cn'

function Textarea({
  className,
  id,
  ...props
}: React.ComponentProps<'textarea'>) {
  const controlId = useFieldControlId(id)

  return (
    <textarea
      id={controlId}
      data-slot="textarea"
      className={cn(
        'border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 flex field-sizing-content min-h-16 w-full rounded-md border bg-transparent px-2.5 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-3 md:text-sm',
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
