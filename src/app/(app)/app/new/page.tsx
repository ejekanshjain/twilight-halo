import { getAuthSession } from '~/lib/auth'
import { NewRestaurantForm } from './_components/new-restaurant-form'

export default async function NewRestaurantPage() {
  const session = await getAuthSession()

  if (!session) {
    return null
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          Onboard New Outlet
        </h1>
        <p className="text-muted-foreground mt-2">
          Create a new restaurant outlet by filling out the details below. This
          will set up your dedicated workspace.
        </p>
      </div>

      <NewRestaurantForm
        defaultEmail={session.user.email ?? ''}
        defaultPhone={session.user.phone ?? undefined}
      />
    </div>
  )
}
