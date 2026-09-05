import { ShieldCheck } from 'lucide-react'
import { Badge } from '~/components/ui/badge'

type DocsRole = 'owner' | 'admin' | 'staff'

const ROLE_LABELS: Record<DocsRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  staff: 'Staff'
}

/**
 * Shows which restaurant roles can use the feature a docs page describes.
 * Place it directly under the page title.
 */
export function Access({ roles, note }: { roles: DocsRole[]; note?: string }) {
  return (
    <div className="text-muted-foreground mt-4 flex flex-wrap items-center gap-2 text-sm">
      <ShieldCheck className="size-4" aria-hidden="true" />
      <span>Who can do this:</span>
      {roles.map(role => (
        <Badge key={role} variant="secondary">
          {ROLE_LABELS[role]}
        </Badge>
      ))}
      {note ? <span>{note}</span> : null}
    </div>
  )
}
