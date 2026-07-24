import { Lock } from 'lucide-react'
import { notFound } from 'next/navigation'
import { ErrorDisplay } from '~/components/error'
import { getRestaurantSettingsAction } from '../../../../actions/restaurants'
import { InvoiceDetailClient } from './_components/invoice-detail-client'

export default async function InvoiceDetailPage({
  params
}: {
  params: Promise<{ restaurantId: string; invoiceId: string }>
}) {
  const { restaurantId, invoiceId } = await params
  const settings = await getRestaurantSettingsAction(restaurantId)

  if (!settings?.data) return notFound()

  if (!settings.data.plan?.enableInvoicing) {
    return (
      <ErrorDisplay
        title="Invoicing Not Available"
        message="Your current plan does not include invoicing. Upgrade your plan to generate invoices and record payments."
        icon={Lock}
      />
    )
  }

  return (
    <InvoiceDetailClient restaurantId={restaurantId} invoiceId={invoiceId} />
  )
}
