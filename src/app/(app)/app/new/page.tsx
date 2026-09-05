import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { getRestaurantsCached } from '~/app/(app)/actions/restaurants'
import { Button } from '~/components/ui/button'
import { getAuthSession } from '~/lib/auth'
import { NewRestaurantForm } from './_components/new-restaurant-form'

export default async function NewRestaurantPage() {
  const session = await getAuthSession()

  if (!session) {
    return null
  }

  const restaurants = await getRestaurantsCached()
  const hasRestaurants = (restaurants.data?.length ?? 0) > 0

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8">
      <div>
        {hasRestaurants ? (
          <Button variant="ghost" size="sm" className="mb-4 -ml-2" asChild>
            <Link href="/app">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to restaurants
            </Link>
          </Button>
        ) : null}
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
        hasRestaurants={hasRestaurants}
      />
    </div>
  )
}
