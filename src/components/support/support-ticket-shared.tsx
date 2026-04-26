import { Badge } from '~/components/ui/badge'

export const supportStatusOptions = [
  { label: 'Open', value: 'open' },
  { label: 'In Progress', value: 'in_progress' },
  { label: 'Waiting Customer', value: 'waiting_customer' },
  { label: 'Resolved', value: 'resolved' },
  { label: 'Closed', value: 'closed' }
] as const

export const supportPriorityOptions = [
  { label: 'Low', value: 'low' },
  { label: 'Medium', value: 'medium' },
  { label: 'High', value: 'high' },
  { label: 'Urgent', value: 'urgent' }
] as const

export type SupportTicketStatus = (typeof supportStatusOptions)[number]['value']
export type SupportTicketPriority =
  (typeof supportPriorityOptions)[number]['value']

export function formatSupportLabel(value: string | null) {
  if (!value) return '-'
  return value.replaceAll('_', ' ').replace(/\b\w/g, char => char.toUpperCase())
}

export function SupportStatusBadge({ status }: { status: string }) {
  const variantMap: Record<
    string,
    'default' | 'secondary' | 'destructive' | 'outline'
  > = {
    open: 'default',
    in_progress: 'secondary',
    waiting_customer: 'outline',
    resolved: 'secondary',
    closed: 'outline'
  }

  return (
    <Badge variant={variantMap[status] || 'default'}>
      {formatSupportLabel(status)}
    </Badge>
  )
}

export function SupportPriorityBadge({
  priority
}: {
  priority: string | null
}) {
  if (!priority) return <span className="text-muted-foreground">-</span>

  const variantMap: Record<
    string,
    'default' | 'secondary' | 'destructive' | 'outline'
  > = {
    low: 'outline',
    medium: 'secondary',
    high: 'default',
    urgent: 'destructive'
  }

  return (
    <Badge variant={variantMap[priority] || 'default'}>
      {formatSupportLabel(priority)}
    </Badge>
  )
}
