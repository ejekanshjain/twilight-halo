import { CreditCard } from 'lucide-react'
import { PageHeading } from '~/components/page-heading'
import { BillingContent } from './_components/billing-content'

export default async function BillingPage({
  params
}: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = await params

  return (
    <div className="flex flex-col gap-6">
      <PageHeading
        icon={CreditCard}
        title="Billing"
        description="Manage your subscription, change plans, and view invoices."
      />
      <BillingContent restaurantId={restaurantId} />
    </div>
  )
}
