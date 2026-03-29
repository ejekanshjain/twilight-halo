import Link from 'next/link'

import { getRestaurants } from '../actions/restaurants'

import { Plus } from 'lucide-react'
import { redirect } from 'next/navigation'
import { ErrorDisplay } from '~/components/error'
import { PageHeading } from '~/components/page-heading'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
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
    return redirect('/app/new')
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <PageHeading
        title="Select a restaurant"
        description="Choose a restaurant to continue to its dashboard."
      >
        <Button variant="outline" size="lg" asChild>
          <Link href="/app/new">
            <Plus />
            New
          </Link>
        </Button>
      </PageHeading>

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
