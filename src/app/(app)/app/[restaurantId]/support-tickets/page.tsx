import { SupportTicketsTable } from '~/components/support/support-tickets-table'

export default async function AppSupportTicketsPage({
  params
}: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = await params

  return (
    <SupportTicketsTable
      mode="app"
      basePath={`/app/${restaurantId}/support-tickets`}
    />
  )
}
