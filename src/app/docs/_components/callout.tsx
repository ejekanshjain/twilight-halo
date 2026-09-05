import { AlertTriangle, Info, Lightbulb } from 'lucide-react'
import type { ComponentType, ReactNode } from 'react'
import { cn } from '~/lib/cn'

type CalloutVariant = 'note' | 'tip' | 'warning'

const VARIANTS: Record<
  CalloutVariant,
  {
    label: string
    icon: ComponentType<{ className?: string }>
    className: string
  }
> = {
  note: {
    label: 'Note',
    icon: Info,
    className: 'border-info/30 bg-info/5 [&_svg]:text-info'
  },
  tip: {
    label: 'Tip',
    icon: Lightbulb,
    className: 'border-success/30 bg-success/5 [&_svg]:text-success'
  },
  warning: {
    label: 'Warning',
    icon: AlertTriangle,
    className: 'border-warning/40 bg-warning/5 [&_svg]:text-warning'
  }
}

/**
 * Highlighted aside for docs pages. Use `note` for context, `tip` for a
 * shortcut, and `warning` for anything that loses data or breaks a flow.
 */
export function Callout({
  variant = 'note',
  title,
  children
}: {
  variant?: CalloutVariant
  title?: string
  children: ReactNode
}) {
  const { label, icon: Icon, className } = VARIANTS[variant]

  return (
    <aside
      role="note"
      className={cn(
        'mt-6 flex gap-3 rounded-lg border p-4 text-sm leading-6',
        '[&_p]:text-foreground [&_li]:leading-6 [&_ol]:mt-2 [&_p]:mt-0 [&_p+p]:mt-2 [&_ul]:mt-2',
        className
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="mb-1 font-semibold">{title ?? label}</p>
        {children}
      </div>
    </aside>
  )
}
