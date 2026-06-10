'use client'

import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Loader2, Plus, Square, TableProperties } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  closeTableSessionAction,
  getLiveSessionAction
} from '~/app/(app)/actions/live-sessions'
import {
  getOrdersAction,
  updateOrderStatusAction
} from '~/app/(app)/actions/orders'
import { useRestaurantContext } from '~/app/(app)/app/_components/restaurant-context'
import { SortOrderEnum } from '~/components/data-table/enum'
import { PageHeading } from '~/components/page-heading'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '~/components/ui/dialog'
import {
  useSafeActionMutation,
  useSafeActionQuery
} from '~/lib/safe-action-client'
import {
  LiveOrderBoard,
  LiveOrderStatus
} from '../../../orders/_components/live-order-board'
import { PlaceSessionOrderDialog } from './place-session-order-dialog'

const SESSION_ORDER_STATUSES: LiveOrderStatus[] = [
  'pending',
  'preparing',
  'ready',
  'completed',
  'cancelled'
]

const ACTIVE_ORDER_STATUSES: LiveOrderStatus[] = [
  'pending',
  'preparing',
  'ready'
]

export function LiveSessionClient({
  restaurantId,
  sessionId
}: {
  restaurantId: string
  sessionId: string
}) {
  const { currencyCode } = useRestaurantContext()
  const queryClient = useQueryClient()
  const router = useRouter()
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null)
  const [placeOrderOpen, setPlaceOrderOpen] = useState(false)
  const [closeDialogOpen, setCloseDialogOpen] = useState(false)

  const ordersQueryKey = `live-session-orders-${sessionId}`

  const { data: session } = useSafeActionQuery(
    `live-session-${sessionId}`,
    getLiveSessionAction,
    { restaurantId, sessionId },
    { refetchInterval: 15_000 }
  )

  const params = useMemo(
    () => ({
      restaurantId,
      sessionId,
      page: 1,
      limit: 100,
      sortBy: 'createdAt' as const,
      sortOrder: SortOrderEnum.ASC,
      filters: { status: SESSION_ORDER_STATUSES }
    }),
    [restaurantId, sessionId]
  )

  const { data, isLoading, dataUpdatedAt } = useSafeActionQuery(
    ordersQueryKey,
    getOrdersAction,
    params,
    { refetchInterval: 10_000 }
  )

  const { mutate: updateStatus } = useSafeActionMutation(
    updateOrderStatusAction,
    {
      onSuccess: data => {
        if (data?.success) {
          toast.success('Order status updated')
          queryClient.invalidateQueries({ queryKey: [ordersQueryKey] })
          queryClient.invalidateQueries({
            queryKey: [`orders-${restaurantId}`]
          })
          queryClient.invalidateQueries({
            queryKey: [`live-orders-${restaurantId}`]
          })
        }
        setPendingOrderId(null)
      },
      onError: err => {
        toast.error(err.message || 'Failed to update status')
        setPendingOrderId(null)
      }
    }
  )

  const { mutate: closeSession, isPending: isClosingSession } =
    useSafeActionMutation(closeTableSessionAction, {
      onSuccess: () => {
        toast.success('Session closed')
        queryClient.invalidateQueries({
          queryKey: [`live-sessions-${restaurantId}`]
        })
        queryClient.invalidateQueries({
          queryKey: [`live-orders-${restaurantId}`]
        })
        setCloseDialogOpen(false)
        router.push(`/app/${restaurantId}/live-sessions`)
      },
      onError: err => toast.error(err.message || 'Failed to close session')
    })

  const orders = useMemo(() => data?.[0] ?? [], [data])
  const lastUpdated = dataUpdatedAt
    ? new Date(dataUpdatedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      })
    : null
  const isSessionClosed = !!session?.endedAt
  const activeOrderCount = orders.filter(o =>
    ACTIVE_ORDER_STATUSES.includes(o.status)
  ).length

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" className="-ml-2" asChild>
        <Link href={`/app/${restaurantId}/live-sessions`}>
          <ArrowLeft className="mr-2 size-4" />
          Back to Live Sessions
        </Link>
      </Button>

      <PageHeading
        title={session?.table ? `${session.table.name} Session` : 'Session'}
        description="Watch this table's active orders and add items for guests."
        icon={TableProperties}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className={
              isSessionClosed
                ? 'bg-muted text-muted-foreground'
                : 'border-success/25 bg-success/10 text-success'
            }
          >
            {isSessionClosed ? 'Closed' : 'Active'}
          </Badge>
          {!isSessionClosed && (
            <>
              <Button size="sm" onClick={() => setPlaceOrderOpen(true)}>
                <Plus className="mr-2 size-4" />
                Place Order
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setCloseDialogOpen(true)}
              >
                <Square className="mr-2 size-4" />
                Close Session
              </Button>
            </>
          )}
        </div>
      </PageHeading>

      <LiveOrderBoard
        orders={orders}
        isLoading={isLoading}
        lastUpdated={lastUpdated}
        restaurantId={restaurantId}
        currencyCode={currencyCode}
        pendingOrderId={pendingOrderId}
        statuses={SESSION_ORDER_STATUSES}
        emptyTitle="No active orders in this session"
        emptyDescription="Use Place Order or wait for guests to order from the table QR."
        onStatusUpdate={(orderId, status) => {
          setPendingOrderId(orderId)
          updateStatus({ orderId, restaurantId, status })
        }}
      />

      <PlaceSessionOrderDialog
        open={placeOrderOpen}
        onOpenChange={setPlaceOrderOpen}
        restaurantId={restaurantId}
        sessionId={sessionId}
        tableName={session?.table?.name ?? 'Table'}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: [ordersQueryKey] })
          queryClient.invalidateQueries({
            queryKey: [`live-sessions-${restaurantId}`]
          })
          queryClient.invalidateQueries({
            queryKey: [`live-orders-${restaurantId}`]
          })
        }}
      />

      <Dialog open={closeDialogOpen} onOpenChange={setCloseDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Close this session?</DialogTitle>
            <DialogDescription>
              This will mark {session?.table?.name ?? 'this table'} as inactive.
              A new order from the customer QR or staff screen will start a new
              session for the table.
            </DialogDescription>
          </DialogHeader>
          {activeOrderCount > 0 && (
            <div className="border-warning/25 bg-warning/10 text-warning rounded-lg border px-3 py-2 text-sm">
              Resolve {activeOrderCount} active order
              {activeOrderCount === 1 ? '' : 's'} before closing this session.
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={isClosingSession}
              onClick={() => setCloseDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={isClosingSession || activeOrderCount > 0}
              onClick={() => closeSession({ restaurantId, sessionId })}
            >
              {isClosingSession && (
                <Loader2 className="mr-2 size-4 animate-spin" />
              )}
              Close Session
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
