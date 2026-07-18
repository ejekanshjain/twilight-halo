import { redirect } from 'next/navigation'
import { getAuthSession } from '~/lib/auth'
import { AcceptInvitation } from './_components/accept-invitation'

export default async function InvitePage({
  params
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params

  const authSession = await getAuthSession()

  if (!authSession) {
    const callbackUrl = `/invite/${token}`
    return redirect(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`)
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <AcceptInvitation token={token} />
    </div>
  )
}
