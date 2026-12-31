'use client'

import { useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  createInvoiceFromOrdersAction,
  getUninvoicedOrdersAction,
  previewInvoiceFromOrdersAction
} from '~/app/(app)/actions/invoices'
import {
  focusWindow,
  moveBetweenCheckboxes,
  ShortcutHint,
  useShortcut
} from '~/components/keyboard'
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
import { isConfirmPress } from '~/lib/keyboard-events'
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

const EMPTY_CUSTOMER = {
  customerName: '',
  customerPhone: '',
  customerEmail: '',
  customerTaxNumber: '',
  customerNotes: ''
}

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
  const [customer, setCustomer] = useState(EMPTY_CUSTOMER)
  // Details typed before ticking any order stay. Otherwise they come from the
  // first ticked order, and unticking it replaces them, edits included, so its
  // guest never ends up on another guest's bill.
  const [isTypedFirst, setIsTypedFirst] = useState(false)
  const [wasUnticked, setWasUnticked] = useState(false)

  const { data: orders, isLoading } = useSafeActionQuery(
    `uninvoiced-orders-${restaurantId}`,
    getUninvoicedOrdersAction,
    { restaurantId, limit: 50 },
    // An order completed a moment ago must be here to bill.
    { enabled: open, staleTime: 0 }
  )

  useShortcut('n', () => setOpen(true))

  // Once the orders load, select the first so the arrows and Space work. Leave
  // focus alone if you already moved into a field.
  const contentRef = useRef<HTMLDivElement>(null)
  const hasOrders = !!orders?.length
  const focusFirstOrder = () => {
    if (document.activeElement !== contentRef.current) return
    contentRef.current?.querySelector<HTMLElement>('[role=checkbox]')?.focus()
  }
  useEffect(() => {
    if (open && hasOrders) focusFirstOrder()
  }, [open, hasOrders])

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
        handleOpenChange(false)
        router.push(`/app/${restaurantId}/invoices/${data.id}`)
      },
      onError: err => toastActionError(err, 'Failed to create invoice')
    }
  )

  function handleOpenChange(next: boolean) {
    if (!next) {
      setSelected(new Set())
      setCustomer(EMPTY_CUSTOMER)
      setIsTypedFirst(false)
      setWasUnticked(false)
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

  const applySelection = (next: Set<string>) => {
    setSelected(next)

    const [previousFirstId] = selected
    const [firstId] = next
    if (isTypedFirst || firstId === previousFirstId) return
    const first = orders?.find(order => order.id === firstId)
    setCustomer(
      first
        ? {
            customerName: first.customerName,
            customerPhone: first.customerPhone ?? '',
            customerEmail: first.customerEmail ?? '',
            customerTaxNumber: first.customerTaxNumber ?? '',
            customerNotes: first.customerNotes ?? ''
          }
        : EMPTY_CUSTOMER
    )
  }

  const toggle = (id: string) => {
    const next = new Set(selected)
    if (!next.delete(id)) next.add(id)
    setWasUnticked(false)
    applySelection(next)
  }

  // Someone else can invoice a ticked order or move it back. Untick it, since
  // you could no longer see it to untick it yourself.
  const listed = [...selected].filter(id => orders?.some(o => o.id === id))
  if (orders && listed.length < selected.size) {
    setWasUnticked(true)
    applySelection(new Set(listed))
  }

  const editCustomer = (field: keyof typeof EMPTY_CUSTOMER, value: string) => {
    const next = { ...customer, [field]: value }
    setCustomer(next)
    if (selected.size === 0) {
      setIsTypedFirst(Object.values(next).some(text => text.trim() !== ''))
    }
  }

  const handleSubmit = () => {
    if (!open || isPending) return
    if (selected.size === 0) {
      toastErrorMessage('Select at least one completed order')
      return
    }
    if (!customer.customerName.trim()) {
      toastErrorMessage('Customer name is required')
      return
    }
    createInvoice({
      restaurantId,
      salesOrderIds: [...selected],
      customer: {
        customerName: customer.customerName.trim(),
        customerPhone: customer.customerPhone.trim() || null,
        customerEmail: customer.customerEmail.trim() || null,
        customerTaxNumber: customer.customerTaxNumber.trim() || null,
        customerNotes: customer.customerNotes.trim() || null
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent
        ref={contentRef}
        className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
        onOpenAutoFocus={event => {
          focusWindow(event)
          focusFirstOrder()
        }}
        onKeyDown={event => {
          if (!isConfirmPress(event)) return
          event.preventDefault()
          handleSubmit()
        }}
      >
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
              <div
                className="max-h-48 space-y-2 overflow-y-auto rounded-lg border p-2"
                onKeyDown={moveBetweenCheckboxes}
              >
                {orders.map(order => (
                  <label
                    key={order.id}
                    className="hover:bg-muted/50 has-focus-visible:bg-muted flex cursor-pointer items-start gap-3 rounded-md px-2 py-2"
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
            <p role="status" className="text-warning text-xs empty:hidden">
              {wasUnticked
                ? 'Someone changed an order you ticked, so it left this list. Check the customer details before you create the invoice.'
                : null}
            </p>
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
                value={customer.customerName}
                onChange={e => editCustomer('customerName', e.target.value)}
                placeholder="Guest name"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-customer-phone">Phone</Label>
              <Input
                id="inv-customer-phone"
                value={customer.customerPhone}
                onChange={e => editCustomer('customerPhone', e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-customer-email">Email</Label>
              <Input
                id="inv-customer-email"
                type="email"
                value={customer.customerEmail}
                onChange={e => editCustomer('customerEmail', e.target.value)}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="inv-customer-tax">Tax number</Label>
              <Input
                id="inv-customer-tax"
                value={customer.customerTaxNumber}
                onChange={e =>
                  editCustomer('customerTaxNumber', e.target.value)
                }
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="inv-customer-notes">Notes</Label>
              <Textarea
                id="inv-customer-notes"
                value={customer.customerNotes}
                onChange={e => editCustomer('customerNotes', e.target.value)}
                rows={2}
              />
            </div>
          </div>
        </div>

        <DialogFooter className="border-border bg-popover shrink-0 border-t px-6 py-4">
          <Button
            variant="outline"
            disabled={isPending}
            onClick={() => handleOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            disabled={isPending || selected.size === 0}
            onClick={handleSubmit}
          >
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Create Invoice
            <ShortcutHint keys={['mod', 'Enter']} />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
