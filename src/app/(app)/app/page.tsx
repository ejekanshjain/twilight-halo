import Link from 'next/link'

import { RestaurantOnboarding } from './components/RestaurantOnboarding'
import { getRestaurants } from './restaurant'

import { ErrorDisplay } from '~/components/error'
import { PageHeading } from '~/components/page-heading'
import { Badge } from '~/components/ui/badge'
import { Card, CardAction, CardHeader, CardTitle } from '~/components/ui/card'

export default async function AppPage() {
  const restaurants = await getRestaurants()

  if (!restaurants.data) {
    return (
      <ErrorDisplay
        title="Something went wrong"
        message="We couldn't load your restaurants. Please try again."
        link={{ href: '/app', text: 'Retry' }}
      />
    )
  }

  if (!restaurants.data.length) {
    return <RestaurantOnboarding />
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <PageHeading
        title="Select a restaurant"
        description="Choose a restaurant to continue to its dashboard."
      />

      <div className="mt-6 grid gap-3">
        {restaurants.data.map(restaurant => (
          <Link
            key={restaurant.id}
            href={`/app/${restaurant.id}/dashboard`}
            className="block focus:outline-none"
          >
            <Card className="hover:bg-muted/50 py-4 transition-colors">
              <CardHeader className="py-0">
                <CardTitle className="flex items-center gap-2">
                  {restaurant.name}
                </CardTitle>
                <CardAction>
                  <Badge variant="secondary">{restaurant.role}</Badge>
                </CardAction>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  )
}
