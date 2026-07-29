import { Activity } from 'lucide-react'
import { PageHeading } from '~/components/page-heading'
import { LiveSessionsClient } from './_components/live-sessions-client'

export default function LiveSessionsPage() {
  return (
    <div className="space-y-6">
      <PageHeading
        title="Live Sessions"
        description="Open table sessions, start service, and monitor orders by table."
        icon={Activity}
      />
      <LiveSessionsClient />
    </div>
  )
}
