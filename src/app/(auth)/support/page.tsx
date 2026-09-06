import { redirect } from 'next/navigation'
import { NuqsAdapter } from 'nuqs/adapters/next/app'
import { SupportTicketsTable } from '~/components/support/support-tickets-table'
import { getAuthSession } from '~/lib/auth'

/**
 * Account-level support, open to any signed-in user including those with no
 * restaurant. Tickets raised here belong to the caller alone. Restaurant
 * tickets live under /app/[restaurantId]/support-tickets instead.
 */
export default async function AccountSupportPage() {
  const authSession = await getAuthSession()

  if (!authSession) {
    return redirect('/login?callbackUrl=/support')
  }

  return (
    <NuqsAdapter>
      <div className="mx-auto w-full max-w-5xl p-4 sm:p-6">
        <SupportTicketsTable mode="account" basePath="/support" />
      </div>
    </NuqsAdapter>
  )
}
