import { Lock } from 'lucide-react'
import { notFound } from 'next/navigation'
import { ErrorDisplay } from '~/components/error'
import { getRestaurantSettingsAction } from '../../../../actions/restaurants'
import { InvoiceDetailClient } from './_components/invoice-detail-client'

export default async function InvoiceDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ restaurantId: string; invoiceId: string }>
  searchParams: Promise<{ from?: string | string[] }>
}) {
  const { restaurantId, invoiceId } = await params
  const { from } = await searchParams
  const settings = await getRestaurantSettingsAction(restaurantId)

  if (!settings?.data) return notFound()

  if (!settings.data.plan?.enableInvoicing) {
    return (
      <ErrorDisplay
        title="Invoicing is not in your plan"
        message="Upgrade your plan to generate invoices and record payments."
        icon={Lock}
      />
    )
  }

  return (
    <InvoiceDetailClient
      restaurantId={restaurantId}
      invoiceId={invoiceId}
      returnToLiveSessions={from === 'live-session'}
    />
  )
}
