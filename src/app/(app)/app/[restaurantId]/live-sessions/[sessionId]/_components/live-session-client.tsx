'use client'

import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Loader2, Plus, Square, TableProperties } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  closeTableSessionWithInvoiceAction,
  previewSessionCloseAction
} from '~/app/(app)/actions/invoices'
import { getLiveSessionAction } from '~/app/(app)/actions/live-sessions'
import { getOrdersAction } from '~/app/(app)/actions/orders'
import { useRestaurantContext } from '~/app/(app)/app/_components/restaurant-context'
import { SortOrderEnum } from '~/components/data-table/enum'
import {
  focusWindow,
  ShortcutHint,
  useAriaShortcut,
  useShortcut
} from '~/components/keyboard'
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
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Textarea } from '~/components/ui/textarea'
import { formatCurrency } from '~/lib/format-currency'
import { formatTime } from '~/lib/format-date'
import { isConfirmPress } from '~/lib/keyboard-events'
import { money } from '~/lib/money'
import {
  useSafeActionMutation,
  useSafeActionQuery
} from '~/lib/safe-action-client'
import { ACTIVE_ORDER_STATUSES } from '~/lib/sales-order-status'
import { toastActionError, toastSuccessMessage } from '~/lib/toast-message'
import {
  LiveOrderBoard,
  type LiveOrderStatus,
  useLiveOrderStatusUpdate
} from '../../../orders/_components/live-order-board'
import { PlaceSessionOrderDialog } from './place-session-order-dialog'

const SESSION_ORDER_STATUSES: LiveOrderStatus[] = [
  'pending',
  'preparing',
  'ready',
  'completed',
  'cancelled'
]

export function LiveSessionClient({
  restaurantId,
  sessionId
}: {
  restaurantId: string
  sessionId: string
}) {
  const { currencyCode, timezone } = useRestaurantContext()
  const queryClient = useQueryClient()
  const router = useRouter()
  const [placeOrderOpen, setPlaceOrderOpen] = useState(false)
  const [closeDialogOpen, setCloseDialogOpen] = useState(false)
  const [newOrderId, setNewOrderId] = useState<string | null>(null)

  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerEmail, setCustomerEmail] = useState('')
  const [customerTaxNumber, setCustomerTaxNumber] = useState('')
  const [customerNotes, setCustomerNotes] = useState('')

  const ordersQueryKey = `live-session-orders-${sessionId}`
  const { pendingOrderId, updateStatus, revertStatus } =
    useLiveOrderStatusUpdate(restaurantId, ordersQueryKey)

  const { data: session } = useSafeActionQuery(
    `live-session-${sessionId}`,
    getLiveSessionAction,
    { restaurantId, sessionId },
    {
      staleTime: 0,
      refetchInterval: 15_000
    }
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
    {
      staleTime: 0,
      refetchInterval: 10_000
    }
  )

  const closePreviewKey = `session-close-preview-${sessionId}`
  const {
    data: closePreview,
    isFetching: isPreviewLoading,
    refetch: refetchPreview
  } = useSafeActionQuery(
    closePreviewKey,
    previewSessionCloseAction,
    { restaurantId, sessionId },
    // A refetch while the window is open would hide the fields mid-typing.
    {
      enabled: closeDialogOpen,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false
    }
  )

  // The suggestion seeds the billing fields once per open. A refetch while the
  // dialog is up must not overwrite the details the operator has typed, since
  // these values go straight onto the invoice.
  const hasSeededCustomer = useRef(false)

  useEffect(() => {
    if (!closeDialogOpen) {
      hasSeededCustomer.current = false
      return
    }

    if (hasSeededCustomer.current || !closePreview?.suggestedCustomer) return
    hasSeededCustomer.current = true

    const c = closePreview.suggestedCustomer
    setCustomerName(c.customerName)
    setCustomerPhone(c.customerPhone ?? '')
    setCustomerEmail(c.customerEmail ?? '')
    setCustomerTaxNumber(c.customerTaxNumber ?? '')
    setCustomerNotes(c.customerNotes ?? '')
  }, [closeDialogOpen, closePreview?.suggestedCustomer])

  const { mutate: closeSession, isPending: isClosingSession } =
    useSafeActionMutation(closeTableSessionWithInvoiceAction, {
      onSuccess: result => {
        if (result?.invoice) {
          toastSuccessMessage(
            `Session closed · Invoice ${result.invoice.invoiceNumber} created`
          )
          queryClient.invalidateQueries({
            queryKey: [`invoices-${restaurantId}`]
          })
          setCloseDialogOpen(false)
          router.push(
            `/app/${restaurantId}/invoices/${result.invoice.id}?from=live-session`
          )
        } else {
          toastSuccessMessage('Session closed')
          setCloseDialogOpen(false)
          router.push(`/app/${restaurantId}/live-sessions`)
        }
        queryClient.invalidateQueries({
          queryKey: [`live-sessions-${restaurantId}`]
        })
        queryClient.invalidateQueries({
          queryKey: [`live-orders-${restaurantId}`]
        })
      },
      onError: err => toastActionError(err, 'Failed to close session')
    })

  const orders = useMemo(() => data?.[0] ?? [], [data])
  const lastUpdated = dataUpdatedAt
    ? formatTime(dataUpdatedAt, { timeZone: timezone, seconds: true })
    : null
  const isSessionClosed = !!session?.endedAt
  const activeOrderCount =
    closePreview?.activeOrderCount ??
    orders.filter(o => ACTIVE_ORDER_STATUSES.includes(o.status)).length

  const billableCount = closePreview?.billableOrders.length ?? 0
  const needsCustomerConfirm =
    billableCount > 0 &&
    (closePreview?.customerDetailsDiffer || billableCount > 0)

  // Orders may have moved since the last check, so never bill from a saved one.
  const openCloseDialog = () => {
    queryClient.removeQueries({ queryKey: [closePreviewKey] })
    setCloseDialogOpen(true)
  }

  // Without the check, the window could promise "no invoice" and create one.
  const canClose =
    closeDialogOpen &&
    !!closePreview &&
    !isClosingSession &&
    !isPreviewLoading &&
    activeOrderCount === 0 &&
    (billableCount === 0 || customerName.trim() !== '')

  const ariaShortcut = useAriaShortcut()
  useShortcut('n', () => setPlaceOrderOpen(true), !isSessionClosed)
  useShortcut('b', openCloseDialog, !isSessionClosed)

  const handleClose = () => {
    if (!canClose) return

    if (billableCount > 0) {
      closeSession({
        restaurantId,
        sessionId,
        customer: {
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim() || null,
          customerEmail: customerEmail.trim() || null,
          customerTaxNumber: customerTaxNumber.trim() || null,
          customerNotes: customerNotes.trim() || null
        }
      })
      return
    }

    closeSession({ restaurantId, sessionId })
  }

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
              <Button
                size="sm"
                onClick={() => setPlaceOrderOpen(true)}
                aria-keyshortcuts={ariaShortcut('N')}
              >
                <Plus className="mr-2 size-4" />
                Place Order
                <ShortcutHint keys={['N']} />
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={openCloseDialog}
                aria-keyshortcuts={ariaShortcut('B')}
              >
                <Square className="mr-2 size-4" />
                Close Session
                <ShortcutHint keys={['B']} />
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
        emptyTitle="No Active Orders in This Session"
        emptyDescription="Use Place Order or wait for guests to order from the table QR."
        isSessionClosed={isSessionClosed}
        newOrderId={newOrderId}
        onStatusUpdate={updateStatus}
        onStatusRevert={revertStatus}
      />

      <PlaceSessionOrderDialog
        open={placeOrderOpen}
        onOpenChange={setPlaceOrderOpen}
        restaurantId={restaurantId}
        sessionId={sessionId}
        tableName={session?.table?.name ?? 'Table'}
        onSuccess={orderId => {
          setNewOrderId(orderId)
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
        <DialogContent
          className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
          onOpenAutoFocus={focusWindow}
          onKeyDown={event => {
            if (!isConfirmPress(event)) return
            event.preventDefault()
            handleClose()
          }}
        >
          <DialogHeader className="border-border shrink-0 border-b px-6 pt-6 pb-4">
            <DialogTitle>Close this Session?</DialogTitle>
            <DialogDescription>
              This marks {session?.table?.name ?? 'this table'} as inactive.
              {billableCount > 0
                ? ' It creates one invoice for the remaining completed orders.'
                : ' The next order from the table starts a new session.'}
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            {isPreviewLoading ? (
              <div className="text-muted-foreground flex items-center gap-2 text-sm">
                <Loader2 className="size-4 animate-spin" />
                Checking orders…
              </div>
            ) : !closePreview ? (
              <div className="space-y-3">
                <p className="text-destructive text-sm">
                  The orders for this table could not be checked, so the session
                  stays open. Check your connection and try again.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => refetchPreview()}
                >
                  Check Again
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                {activeOrderCount > 0 && (
                  <div className="border-warning/25 bg-warning/10 text-warning rounded-lg border px-3 py-2 text-sm">
                    Resolve {activeOrderCount} active order
                    {activeOrderCount === 1 ? '' : 's'} before closing this
                    session.
                  </div>
                )}

                {billableCount > 0 && activeOrderCount === 0 && (
                  <div className="space-y-3">
                    <div className="bg-muted/40 rounded-lg border px-3 py-2 text-sm">
                      <p className="font-medium">
                        {billableCount} order
                        {billableCount === 1 ? '' : 's'} will be invoiced
                      </p>
                      <p className="text-muted-foreground text-xs">
                        Est. total{' '}
                        {formatCurrency(
                          closePreview?.currencyCode || currencyCode,
                          closePreview?.estimatedTotal ?? 0
                        )}
                        {closePreview &&
                          money(closePreview.estimatedChargeSubtotal).gt(0) && (
                            <>
                              {' '}
                              including{' '}
                              {formatCurrency(
                                closePreview.currencyCode,
                                closePreview.estimatedChargeSubtotal
                              )}{' '}
                              of charges
                            </>
                          )}
                      </p>
                      <ul className="text-muted-foreground mt-2 space-y-0.5 text-xs">
                        {closePreview?.billableOrders.map(o => (
                          <li key={o.id}>
                            #{o.orderNumber} · {o.customerName} ·{' '}
                            {formatCurrency(
                              o.currencyCode || currencyCode,
                              o.total
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {closePreview?.customerDetailsDiffer && (
                      <p className="text-warning text-xs">
                        Customer details differ across orders. Confirm the
                        invoice customer below.
                      </p>
                    )}

                    {needsCustomerConfirm && (
                      <div className="grid gap-2">
                        <div className="space-y-1">
                          <Label htmlFor="close-customer-name">
                            Customer name *
                          </Label>
                          <Input
                            id="close-customer-name"
                            value={customerName}
                            onChange={e => setCustomerName(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="close-customer-phone">Phone</Label>
                          <Input
                            id="close-customer-phone"
                            value={customerPhone}
                            onChange={e => setCustomerPhone(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="close-customer-email">Email</Label>
                          <Input
                            id="close-customer-email"
                            value={customerEmail}
                            onChange={e => setCustomerEmail(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="close-customer-tax">Tax number</Label>
                          <Input
                            id="close-customer-tax"
                            value={customerTaxNumber}
                            onChange={e => setCustomerTaxNumber(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="close-customer-notes">Notes</Label>
                          <Textarea
                            id="close-customer-notes"
                            value={customerNotes}
                            onChange={e => setCustomerNotes(e.target.value)}
                            rows={2}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {billableCount === 0 && activeOrderCount === 0 && (
                  <p className="text-muted-foreground text-sm">
                    No uninvoiced completed orders. The session will close
                    without creating an invoice.
                  </p>
                )}
              </div>
            )}
          </div>

          <DialogFooter className="border-border bg-popover shrink-0 border-t px-6 py-4">
            <Button
              variant="outline"
              disabled={isClosingSession}
              onClick={() => setCloseDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={!canClose}
              onClick={handleClose}
            >
              {isClosingSession && (
                <Loader2 className="mr-2 size-4 animate-spin" />
              )}
              {billableCount > 0 ? 'Close & Invoice' : 'Close Session'}
              <ShortcutHint keys={['mod', 'Enter']} />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
