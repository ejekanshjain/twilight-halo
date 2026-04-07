'use client'

import { Loader2, ShoppingBag } from 'lucide-react'
import { use } from 'react'
import { PageHeading } from '~/components/page-heading'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { getOrdersAction } from '../../../actions/orders'
import { OrderList } from './_components/order-list'

export default function OrdersPage(props: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = use(props.params)

  const { data: orders, isLoading } = useSafeActionQuery(
    `orders-${restaurantId}`,
    getOrdersAction,
    restaurantId
  )

  return (
    <div className="flex flex-col gap-8">
      <PageHeading
        title="Orders"
        description="View and manage real-time orders from your restaurant storefront."
        icon={ShoppingBag}
      />

      {isLoading ? (
        <div className="border-border bg-muted/30 flex h-64 items-center justify-center rounded-xl border border-dashed">
          <Loader2 className="text-muted-foreground h-8 w-8 animate-spin" />
        </div>
      ) : (
        <OrderList restaurantId={restaurantId} initialData={orders || []} />
      )}
    </div>
  )
}
