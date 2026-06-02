import type { ReactNode } from 'react'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '~/components/ui/card'
import { cn } from '~/lib/cn'

type ChartCardProps = {
  title: string
  description?: string
  action?: ReactNode
  className?: string
  contentClassName?: string
  children: ReactNode
}

/** Card shell for a chart with a consistent header and padded body. */
export function ChartCard({
  title,
  description,
  action,
  className,
  contentClassName,
  children
}: ChartCardProps) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
        {action ? <CardAction>{action}</CardAction> : null}
      </CardHeader>
      <CardContent className={cn('px-2 sm:px-6', contentClassName)}>
        {children}
      </CardContent>
    </Card>
  )
}
