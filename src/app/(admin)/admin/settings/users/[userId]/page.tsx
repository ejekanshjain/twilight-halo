import { eq } from 'drizzle-orm'
import { Users } from 'lucide-react'
import { notFound } from 'next/navigation'
import { PageHeading } from '~/components/page-heading'
import { db } from '~/db'
import { usersTable } from '~/db/schema'
import { UserForm } from '../user-form'

interface PageProps {
  params: Promise<{
    userId: string
  }>
}

export default async function AdminUserEditPage({
  params: nextParams
}: PageProps) {
  const params = await nextParams
  const user = await db.query.usersTable.findFirst({
    where: eq(usersTable.id, params.userId)
  })

  if (!user) {
    return notFound()
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Edit user"
        description="Update user details, role and status."
        icon={Users}
      />
      <UserForm
        mode="edit"
        initialData={{
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          phone: user.phone
        }}
      />
    </div>
  )
}
