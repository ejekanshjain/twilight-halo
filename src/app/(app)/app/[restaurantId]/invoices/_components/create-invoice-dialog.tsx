'use client'

import { useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import {
  createInvoiceFromOrdersAction,
  getUninvoicedOrdersAction,
  previewInvoiceFromOrdersAction
} from '~/app/(app)/actions/invoices'
import { Button } from '~/components/ui/button'
import { Checkbox } from '~/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '~/components/ui/dialog'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Textarea } from '~/components/ui/textarea'
import { formatCurrency } from '~/lib/format-currency'
import { money } from '~/lib/money'
import {
  useSafeActionMutation,
  useSafeActionQuery
} from '~/lib/safe-action-client'
import { salesOrderSourceLabel } from '~/lib/sales-order-source'
import {
  toastActionError,
  toastErrorMessage,
  toastSuccessMessage
} from '~/lib/toast-message'
import { useRestaurantContext } from '../../../_components/restaurant-context'

export function CreateInvoiceDialog({
  restaurantId,
  children,
  onCreated
}: {
  restaurantId: string
  children: React.ReactNode
  onCreated?: () => void
}) {
  const { currencyCode } = useRestaurantContext()
  const queryClient = useQueryClient()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerEmail, setCustomerEmail] = useState('')
  const [customerTaxNumber, setCustomerTaxNumber] = useState('')
  const [customerNotes, setCustomerNotes] = useState('')

  const { data: orders, isLoading } = useSafeActionQuery(
    `uninvoiced-orders-${restaurantId}`,
    getUninvoicedOrdersAction,
    { restaurantId, limit: 50 },
    { enabled: open }
  )

  const { mutate: createInvoice, isPending } = useSafeActionMutation(
    createInvoiceFromOrdersAction,
    {
      onSuccess: data => {
        if (!data) return
        toastSuccessMessage(`Invoice ${data.invoiceNumber} created`)
        queryClient.invalidateQueries({
          queryKey: [`invoices-${restaurantId}`]
        })
        queryClient.invalidateQueries({
          queryKey: [`uninvoiced-orders-${restaurantId}`]
        })
        onCreated?.()
        setOpen(false)
        router.push(`/app/${restaurantId}/invoices/${data.id}`)
      },
      onError: err => toastActionError(err, 'Failed to create invoice')
    }
  )

  function handleOpenChange(next: boolean) {
    if (!next) {
      setSelected(new Set())
      setCustomerName('')
      setCustomerPhone('')
      setCustomerEmail('')
      setCustomerTaxNumber('')
      setCustomerNotes('')
    }
    setOpen(next)
  }

  const selectedOrders = useMemo(
    () => (orders ?? []).filter(o => selected.has(o.id)),
    [orders, selected]
  )

  // The server recomputes the invoice from the order lines, so the figure
  // shown is the one the invoice will print. Under the `invoice` policy it
  // can differ from the sum of order totals, which stands in while it loads.
  const selectedIds = useMemo(() => [...selected].sort(), [selected])
  const { data: preview } = useSafeActionQuery(
    `invoice-preview-${restaurantId}`,
    previewInvoiceFromOrdersAction,
    { restaurantId, salesOrderIds: selectedIds },
    { enabled: open && selectedIds.length > 0 }
  )
  const estimatedTotal = useMemo(
    () =>
      selectedOrders
        .reduce((acc, o) => acc.add(money(o.total)), money(0))
        .toString(),
    [selectedOrders]
  )

  const prefillCustomerFromOrder = (orderId: string) => {
    if (customerName || !orders?.length) return
    const order = orders.find(o => o.id === orderId)
    if (!order) return
    setCustomerName(order.customerName)
    setCustomerPhone(order.customerPhone ?? '')
    setCustomerEmail(order.customerEmail ?? '')
    setCustomerTaxNumber(order.customerTaxNumber ?? '')
    setCustomerNotes(order.customerNotes ?? '')
  }

  const toggle = (id: string) => {
    const adding = !selected.has(id)
    const isFirstSelection = selected.size === 0
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
    if (adding && isFirstSelection) {
      prefillCustomerFromOrder(id)
    }
  }

  const handleSubmit = () => {
    if (selected.size === 0) {
      toastErrorMessage('Select at least one completed order')
      return
    }
    if (!customerName.trim()) {
      toastErrorMessage('Customer name is required')
      return
    }
    createInvoice({
      restaurantId,
      salesOrderIds: [...selected],
      customer: {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim() || null,
        customerEmail: customerEmail.trim() || null,
        customerTaxNumber: customerTaxNumber.trim() || null,
        customerNotes: customerNotes.trim() || null
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="border-border shrink-0 border-b px-6 pt-6 pb-4">
          <DialogTitle>Create Invoice</DialogTitle>
          <DialogDescription>
            Select completed, uninvoiced orders and confirm customer details.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Orders</legend>
            {isLoading ? (
              <div className="text-muted-foreground flex items-center gap-2 text-sm">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading orders…
              </div>
            ) : !orders?.length ? (
              <p className="text-muted-foreground text-sm">
                No uninvoiced completed orders.
              </p>
            ) : (
              <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border p-2">
                {orders.map(order => (
                  <label
                    key={order.id}
                    className="hover:bg-muted/50 flex cursor-pointer items-start gap-3 rounded-md px-2 py-2"
                  >
                    <Checkbox
                      checked={selected.has(order.id)}
                      onCheckedChange={() => toggle(order.id)}
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-semibold">
                          #{order.orderNumber}
                        </span>
                        <span className="text-sm font-medium">
                          {formatCurrency(
                            order.currencyCode || currencyCode,
                            order.total
                          )}
                        </span>
                      </div>
                      <p className="text-muted-foreground truncate text-xs">
                        {order.customerName}
                        {order.table?.name ? ` · ${order.table.name}` : ''}
                        {` · ${salesOrderSourceLabel(order.source)}`}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            )}
            {selected.size > 0 && (
              <p className="text-muted-foreground text-xs">
                {selected.size} order{selected.size === 1 ? '' : 's'} ·{' '}
                {preview ? 'total' : 'est.'}{' '}
                {formatCurrency(currencyCode, preview?.total ?? estimatedTotal)}
                {preview && money(preview.chargeSubtotal).gt(0) && (
                  <>
                    {' '}
                    including{' '}
                    {formatCurrency(currencyCode, preview.chargeSubtotal)} of
                    charges
                  </>
                )}
              </p>
            )}
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="inv-customer-name">Customer name *</Label>
              <Input
                id="inv-customer-name"
                value={customerName}
                onChange={e => setCustomerName(e.target.value)}
                placeholder="Guest name"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-customer-phone">Phone</Label>
              <Input
                id="inv-customer-phone"
                value={customerPhone}
                onChange={e => setCustomerPhone(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-customer-email">Email</Label>
              <Input
                id="inv-customer-email"
                type="email"
                value={customerEmail}
                onChange={e => setCustomerEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="inv-customer-tax">Tax number</Label>
              <Input
                id="inv-customer-tax"
                value={customerTaxNumber}
                onChange={e => setCustomerTaxNumber(e.target.value)}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="inv-customer-notes">Notes</Label>
              <Textarea
                id="inv-customer-notes"
                value={customerNotes}
                onChange={e => setCustomerNotes(e.target.value)}
                rows={2}
              />
            </div>
          </div>
        </div>

        <DialogFooter className="border-border bg-popover shrink-0 border-t px-6 py-4">
          <Button
            variant="outline"
            disabled={isPending}
            onClick={() => setOpen(false)}
          >
            Cancel
          </Button>
          <Button
            disabled={isPending || selected.size === 0}
            onClick={handleSubmit}
          >
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Create invoice
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
