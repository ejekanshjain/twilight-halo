import { notFound } from 'next/navigation'
import { getAuthSession } from '~/lib/auth'
import { AdminDashboard } from './_components/admin-dashboard'

export default async function AdminPage() {
  const authSession = await getAuthSession()

  if (!authSession?.isAdmin) {
    return notFound()
  }

  return <AdminDashboard isSuperAdmin={authSession.isSuperAdmin} />
}
