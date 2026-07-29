import { Activity } from 'lucide-react'
import { PageHeading } from '~/components/page-heading'
import { LiveOrdersClient } from './_components/live-orders-client'

export default function LiveOrdersPage() {
  return (
    <div className="space-y-6">
      <PageHeading
        title="Live Orders"
        description="Active orders across all tables, refreshing every 15 seconds."
        icon={Activity}
      />
      <LiveOrdersClient />
    </div>
  )
}
