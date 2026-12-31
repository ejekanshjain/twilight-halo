'use client'

import { useQueryClient } from '@tanstack/react-query'
import type Decimal from 'decimal.js'
import {
  ArrowLeft,
  Ban,
  FileText,
  Loader2,
  RotateCcw,
  Wallet
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import {
  getInvoiceByIdAction,
  recordPaymentAction,
  refundPaymentAction,
  voidInvoiceAction,
  voidPaymentAction
} from '~/app/(app)/actions/invoices'
import {
  ShortcutHint,
  useAriaShortcut,
  useShortcut
} from '~/components/keyboard'
import { PageHeading } from '~/components/page-heading'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '~/components/ui/select'
import { Separator } from '~/components/ui/separator'
import { Textarea } from '~/components/ui/textarea'
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from '~/lib/billing-domain'
import { chargeLabel } from '~/lib/charges-domain'
import { getCountry, isCountryCode } from '~/lib/country'
import { moneyInputStep } from '~/lib/currency'
import { formatCurrency } from '~/lib/format-currency'
import { formatDate, formatDateTime } from '~/lib/format-date'
import { isConfirmPress } from '~/lib/keyboard-events'
import { money } from '~/lib/money'
import { canManageBilling } from '~/lib/rbac'
import {
  useSafeActionMutation,
  useSafeActionQuery
} from '~/lib/safe-action-client'
import { salesOrderSourceLabel } from '~/lib/sales-order-source'
import { toastActionError, toastSuccessMessage } from '~/lib/toast-message'
import { useRestaurantContext } from '../../../../_components/restaurant-context'

const METHODS = Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]

function settlementClass(status: string) {
  switch (status) {
    case 'paid':
      return 'bg-success/15 text-success border-success/20'
    case 'partially_paid':
      return 'bg-warning/15 text-warning border-warning/20'
    default:
      return 'bg-muted text-muted-foreground border-border'
  }
}

export function InvoiceDetailClient({
  restaurantId,
  invoiceId,
  returnToLiveSessions
}: {
  restaurantId: string
  invoiceId: string
  // True when closing a table session opened this invoice. Paying it in full
  // then counts down and returns you to Live Sessions.
  returnToLiveSessions: boolean
}) {
  const queryClient = useQueryClient()
  const queryKey = `invoice-${invoiceId}`
  // Voids and refunds are owner/admin only; staff can record payments.
  const { role, timezone } = useRestaurantContext()
  const canReverse = canManageBilling(role)

  const { data: invoice, isLoading } = useSafeActionQuery(
    queryKey,
    getInvoiceByIdAction,
    { restaurantId, invoiceId }
  )

  const [payOpen, setPayOpen] = useState(false)
  const [isReturning, setIsReturning] = useState(false)
  const [voidInvoiceOpen, setVoidInvoiceOpen] = useState(false)
  const [voidPaymentId, setVoidPaymentId] = useState<string | null>(null)
  const [refundPaymentId, setRefundPaymentId] = useState<string | null>(null)

  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash')
  const [payAmount, setPayAmount] = useState('')
  const [payRef, setPayRef] = useState('')
  const [payNotes, setPayNotes] = useState('')

  const [voidReason, setVoidReason] = useState('')
  const [voidPaymentReason, setVoidPaymentReason] = useState('')

  const [refundMethod, setRefundMethod] = useState<PaymentMethod>('cash')
  const [refundAmount, setRefundAmount] = useState('')
  const [refundReason, setRefundReason] = useState('')
  const [refundRef, setRefundRef] = useState('')

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: [queryKey] })
    queryClient.invalidateQueries({ queryKey: [`invoices-${restaurantId}`] })
  }

  const { mutate: recordPayment, isPending: isPaying } = useSafeActionMutation(
    recordPaymentAction,
    {
      onSuccess: result => {
        toastSuccessMessage(
          invoice && result?.settlementStatus === 'partially_paid'
            ? `Payment recorded. ${formatCurrency(invoice.currencyCode, result.balanceDue)} still due`
            : 'Payment recorded'
        )
        if (returnToLiveSessions && result?.settlementStatus === 'paid') {
          setIsReturning(true)
        }
        setPayOpen(false)
        invalidate()
      },
      onError: err => toastActionError(err, 'Failed to record payment')
    }
  )

  const { mutate: voidPayment, isPending: isVoidingPayment } =
    useSafeActionMutation(voidPaymentAction, {
      onSuccess: () => {
        toastSuccessMessage('Payment voided')
        setVoidPaymentId(null)
        setVoidPaymentReason('')
        invalidate()
      },
      onError: err => toastActionError(err, 'Failed to void payment')
    })

  const { mutate: refundPayment, isPending: isRefunding } =
    useSafeActionMutation(refundPaymentAction, {
      onSuccess: () => {
        toastSuccessMessage('Refund recorded')
        setRefundPaymentId(null)
        setRefundAmount('')
        setRefundReason('')
        setRefundRef('')
        invalidate()
      },
      onError: err => toastActionError(err, 'Failed to record refund')
    })

  const { mutate: voidInvoice, isPending: isVoidingInvoice } =
    useSafeActionMutation(voidInvoiceAction, {
      onSuccess: () => {
        toastSuccessMessage('Invoice voided')
        setVoidInvoiceOpen(false)
        setVoidReason('')
        invalidate()
      },
      onError: err => toastActionError(err, 'Failed to void invoice')
    })

  const canPay =
    invoice?.status === 'issued' && invoice.settlementStatus !== 'paid'

  const openPayment = () => {
    if (!invoice) return
    setPayMethod('cash')
    setPayAmount(invoice.balanceDue)
    setPayRef('')
    setPayNotes('')
    setPayOpen(true)
  }

  const ariaShortcut = useAriaShortcut()
  useShortcut('p', openPayment, canPay)

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="text-muted-foreground h-6 w-6 animate-spin" />
      </div>
    )
  }

  if (!invoice) {
    return (
      <div className="py-24 text-center">
        <p className="text-muted-foreground">Invoice not found.</p>
        <Button variant="outline" size="sm" className="mt-4" asChild>
          <Link href={`/app/${restaurantId}/invoices`}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to invoices
          </Link>
        </Button>
      </div>
    )
  }

  const currency = invoice.currencyCode

  // One row per charge as the guest knows it. An invoice for several orders
  // carries a row per order, so the same charge is added up here; a charge
  // whose value changed between orders stays on its own row.
  const chargeRows = Array.from(
    invoice.charges
      .reduce((rows, charge) => {
        const key = `${charge.name}|${charge.type}|${money(charge.value).toString()}`
        const row = rows.get(key)
        rows.set(key, {
          key,
          label: chargeLabel(charge),
          subtotal: (row ? row.subtotal : money(0)).add(charge.subtotal)
        })
        return rows
      }, new Map<string, { key: string; label: string; subtotal: Decimal }>())
      .values()
  )
  // Each row is rounded on its own, while the header rounds tax once for the
  // whole invoice. Settle the difference on the largest row, so the rows add
  // up to the charges the invoice totals without pushing a small one below
  // zero.
  const largestChargeRow = chargeRows.reduce<
    (typeof chargeRows)[number] | null
  >(
    (largest, row) =>
      !largest || row.subtotal.gt(largest.subtotal) ? row : largest,
    null
  )
  if (largestChargeRow) {
    largestChargeRow.subtotal = largestChargeRow.subtotal.add(
      money(invoice.chargeSubtotal).sub(
        chargeRows.reduce((acc, row) => acc.add(row.subtotal), money(0))
      )
    )
  }

  const taxNumberLabel =
    (isCountryCode(invoice.restaurantCountry)
      ? getCountry(invoice.restaurantCountry).taxIds.find(
          field => field.key === 'taxNumber'
        )?.label
      : undefined) ?? 'Tax number'
  const isIssued = invoice.status === 'issued'
  const canVoidInvoice =
    canReverse &&
    isIssued &&
    money(invoice.amountPaid).isZero() &&
    invoice.payments.every(
      p => p.status === 'voided' || p.status === 'refunded'
    )

  const savePayment = () => {
    // The window keeps focus while it fades out, so a late Enter still runs
    // this and would record a part payment twice.
    if (isPaying || !payOpen) return
    recordPayment({
      restaurantId,
      invoiceId,
      method: payMethod,
      amount: payAmount,
      paymentReference: payRef || null,
      notes: payNotes || null
    })
  }

  const refundTarget = invoice.payments.find(p => p.id === refundPaymentId)

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" className="-ml-2" asChild>
        <Link href={`/app/${restaurantId}/invoices`}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Invoices
        </Link>
      </Button>

      {isReturning && (
        <ReturnCountdown
          href={`/app/${restaurantId}/live-sessions`}
          onStay={() => setIsReturning(false)}
        />
      )}

      <PageHeading
        title={`Invoice ${invoice.invoiceNumber}`}
        description={`Issued ${formatDateTime(invoice.issuedAt, { timeZone: timezone })}${
          invoice.issuedBy?.name ? ` by ${invoice.issuedBy.name}` : ''
        }`}
        icon={FileText}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className={
              invoice.status === 'voided'
                ? 'bg-destructive/15 text-destructive border-destructive/20'
                : 'bg-info/15 text-info border-info/20'
            }
          >
            {invoice.status}
          </Badge>
          {isIssued && (
            <Badge
              variant="outline"
              className={settlementClass(invoice.settlementStatus)}
            >
              {invoice.settlementStatus.replaceAll('_', ' ')}
            </Badge>
          )}
          {invoice.refundStatus !== 'none' && (
            <Badge
              variant="outline"
              className="bg-warning/15 text-warning border-warning/20"
            >
              {invoice.refundStatus.replaceAll('_', ' ')}
            </Badge>
          )}
          {canPay && (
            <Button
              size="sm"
              onClick={openPayment}
              aria-keyshortcuts={ariaShortcut('P')}
            >
              <Wallet className="mr-2 h-4 w-4" />
              Record Payment
              <ShortcutHint keys={['P']} />
            </Button>
          )}
          {canVoidInvoice && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setVoidInvoiceOpen(true)}
            >
              <Ban className="mr-2 h-4 w-4" />
              Void invoice
            </Button>
          )}
        </div>
      </PageHeading>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Line items</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {invoice.items.map(item => (
              <div key={item.id} className="space-y-1">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-medium">
                      {item.itemName}{' '}
                      <span className="text-muted-foreground font-normal">
                        × {item.quantity}
                      </span>
                    </p>
                    {item.addOns.length > 0 && (
                      <p className="text-muted-foreground text-xs">
                        {item.addOns.map(a => a.addOnName).join(', ')}
                      </p>
                    )}
                  </div>
                  <p className="font-mono text-sm">
                    {formatCurrency(currency, item.total)}
                  </p>
                </div>
              </div>
            ))}
            <Separator />
            <div className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span>{formatCurrency(currency, invoice.itemSubtotal)}</span>
              </div>
              {chargeRows.map(row => (
                <div key={row.key} className="flex justify-between">
                  <span className="text-muted-foreground">{row.label}</span>
                  <span>
                    {formatCurrency(currency, row.subtotal.toString())}
                  </span>
                </div>
              ))}
              {money(invoice.totalDiscount).gt(0) && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Discount</span>
                  <span>
                    -{formatCurrency(currency, invoice.totalDiscount)}
                  </span>
                </div>
              )}
              {money(invoice.totalTax).gt(0) && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Tax</span>
                  <span>{formatCurrency(currency, invoice.totalTax)}</span>
                </div>
              )}
              {invoice.taxSummary.map(row => (
                <div
                  key={row.id}
                  className="text-muted-foreground flex justify-between text-xs"
                >
                  <span>
                    {row.name} {money(row.rate).toString()}% on{' '}
                    {formatCurrency(currency, row.taxable)}
                  </span>
                  <span>{formatCurrency(currency, row.amount)}</span>
                </div>
              ))}
              {invoice.taxRounding === 'invoice' &&
                invoice.taxSummary.length > 0 && (
                  <p className="text-muted-foreground text-xs">
                    Tax is rounded once per rate for the whole invoice. These
                    rows are the tax figures that count; per-line tax is
                    informational.
                  </p>
                )}
              <div className="flex justify-between text-base font-semibold">
                <span>Total</span>
                <span>{formatCurrency(currency, invoice.total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Paid (net)</span>
                <span>{formatCurrency(currency, invoice.amountPaid)}</span>
              </div>
              {money(invoice.amountRefunded).gt(0) && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Refunded</span>
                  <span>
                    {formatCurrency(currency, invoice.amountRefunded)}
                  </span>
                </div>
              )}
              <div className="flex justify-between font-medium">
                <span>Balance due</span>
                <span>{formatCurrency(currency, invoice.balanceDue)}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Customer</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p className="font-medium">{invoice.customerName}</p>
              {invoice.customerPhone && (
                <p className="text-muted-foreground">{invoice.customerPhone}</p>
              )}
              {invoice.customerEmail && (
                <p className="text-muted-foreground">{invoice.customerEmail}</p>
              )}
              {invoice.customerTaxNumber && (
                <p className="text-muted-foreground">
                  Tax: {invoice.customerTaxNumber}
                </p>
              )}
              {invoice.tableName && (
                <p className="text-muted-foreground">
                  Table: {invoice.tableName}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Restaurant</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p className="font-medium">{invoice.restaurantName}</p>
              <p className="text-muted-foreground">
                {invoice.restaurantAddressLine1}
                {invoice.restaurantAddressLine2
                  ? `, ${invoice.restaurantAddressLine2}`
                  : ''}
              </p>
              <p className="text-muted-foreground">
                {invoice.restaurantCity}
                {invoice.restaurantState
                  ? `, ${invoice.restaurantState}`
                  : ''}{' '}
                {invoice.restaurantPostalCode}
              </p>
              {invoice.restaurantGstin && (
                <p className="text-muted-foreground">
                  GSTIN: {invoice.restaurantGstin}
                </p>
              )}
              {invoice.restaurantPan && (
                <p className="text-muted-foreground">
                  PAN: {invoice.restaurantPan}
                </p>
              )}
              {invoice.restaurantTaxNumber && (
                <p className="text-muted-foreground">
                  {taxNumberLabel}: {invoice.restaurantTaxNumber}
                </p>
              )}
            </CardContent>
          </Card>

          {invoice.orders.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Orders</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {invoice.orders.map(link => (
                  <div
                    key={link.id}
                    className="flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/app/${restaurantId}/orders/${link.salesOrder.id}`}
                        className="text-primary font-mono hover:underline"
                      >
                        #{link.salesOrder.orderNumber}
                      </Link>
                      <p className="text-muted-foreground text-xs">
                        {salesOrderSourceLabel(link.salesOrder.source)}
                      </p>
                    </div>
                    <span className="text-muted-foreground text-xs">
                      {link.releasedAt ? 'Released' : 'Active'}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Payments</CardTitle>
        </CardHeader>
        <CardContent>
          {invoice.payments.length === 0 ? (
            <p className="text-muted-foreground text-sm">No payments yet.</p>
          ) : (
            <div className="space-y-4">
              {invoice.payments.map(payment => {
                const remaining = payment.refundableAmount
                const canVoidPayment =
                  canReverse &&
                  isIssued &&
                  payment.status === 'completed' &&
                  money(payment.refundedAmount).isZero()
                const canRefund =
                  canReverse &&
                  isIssued &&
                  payment.status !== 'voided' &&
                  payment.status !== 'refunded' &&
                  money(remaining).gt(0)

                return (
                  <div key={payment.id} className="rounded-lg border px-4 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold">
                            {payment.paymentNumber}
                          </span>
                          <Badge variant="outline" className="text-xs">
                            {PAYMENT_METHOD_LABELS[
                              payment.method as PaymentMethod
                            ] ?? payment.method}
                          </Badge>
                          <Badge
                            variant="outline"
                            className={
                              payment.status === 'voided'
                                ? 'bg-destructive/15 text-destructive border-destructive/20'
                                : payment.status === 'refunded'
                                  ? 'bg-muted text-muted-foreground'
                                  : 'bg-success/15 text-success border-success/20'
                            }
                          >
                            {payment.status.replaceAll('_', ' ')}
                          </Badge>
                        </div>
                        <p className="text-muted-foreground mt-1 text-xs">
                          {formatDate(payment.receivedAt, {
                            short: true,
                            noYear: true,
                            time: true,
                            timeZone: timezone
                          })}
                          {payment.recordedBy?.name
                            ? ` · ${payment.recordedBy.name}`
                            : ''}
                          {payment.paymentReference
                            ? ` · Ref ${payment.paymentReference}`
                            : ''}
                        </p>
                        {payment.voidReason && (
                          <p className="text-destructive mt-1 text-xs">
                            Void: {payment.voidReason}
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="font-mono font-semibold">
                          {formatCurrency(currency, payment.amount)}
                        </p>
                        {money(payment.refundedAmount).gt(0) && (
                          <p className="text-muted-foreground text-xs">
                            Refunded{' '}
                            {formatCurrency(currency, payment.refundedAmount)}
                          </p>
                        )}
                      </div>
                    </div>

                    {payment.refunds.length > 0 && (
                      <div className="border-muted mt-3 space-y-1 border-t pt-2">
                        {payment.refunds.map(refund => (
                          <div
                            key={refund.id}
                            className="text-muted-foreground flex justify-between text-xs"
                          >
                            <span>
                              Refund ·{' '}
                              {PAYMENT_METHOD_LABELS[
                                refund.method as PaymentMethod
                              ] ?? refund.method}{' '}
                              · {refund.reason}
                            </span>
                            <span>
                              {formatCurrency(currency, refund.amount)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {(canVoidPayment || canRefund) && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {canRefund && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setRefundPaymentId(payment.id)
                              setRefundAmount(remaining)
                              setRefundMethod(payment.method as PaymentMethod)
                            }}
                          >
                            <RotateCcw className="mr-1 h-3.5 w-3.5" />
                            Refund
                          </Button>
                        )}
                        {canVoidPayment && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => setVoidPaymentId(payment.id)}
                          >
                            <Ban className="mr-1 h-3.5 w-3.5" />
                            Void entry
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {invoice.status === 'voided' && (
        <Card className="border-destructive/30">
          <CardContent className="text-destructive py-4 text-sm">
            Voided
            {invoice.voidedAt
              ? ` on ${formatDateTime(invoice.voidedAt, { timeZone: timezone })}`
              : ''}
            {invoice.voidedBy?.name ? ` by ${invoice.voidedBy.name}` : ''}
            {invoice.voidReason ? `: ${invoice.voidReason}` : ''}
          </CardContent>
        </Card>
      )}

      {/* Record payment */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent
          onKeyDown={event => {
            if (!isConfirmPress(event)) return
            event.preventDefault()
            savePayment()
          }}
        >
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
            <DialogDescription>
              Balance due: {formatCurrency(currency, invoice.balanceDue)}.
              Overpayment is not allowed.
            </DialogDescription>
          </DialogHeader>
          <form
            id="record-payment"
            className="grid gap-3"
            onSubmit={event => {
              event.preventDefault()
              savePayment()
            }}
          >
            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">Method</legend>
              <div className="flex flex-wrap gap-2">
                {METHODS.map(m => (
                  <label
                    key={m}
                    className="border-input has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:ring-ring/50 has-checked:text-primary hover:bg-muted cursor-pointer rounded-md border px-3 py-1.5 text-sm font-medium has-focus-visible:ring-3"
                  >
                    <input
                      type="radio"
                      name="pay-method"
                      value={m}
                      checked={payMethod === m}
                      onChange={() => setPayMethod(m)}
                      className="sr-only"
                    />
                    {PAYMENT_METHOD_LABELS[m]}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="space-y-1.5">
              <Label htmlFor="pay-amount">Amount</Label>
              <Input
                id="pay-amount"
                type="number"
                inputMode="decimal"
                step={moneyInputStep(currency)}
                value={payAmount}
                onChange={e => setPayAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-ref">Reference (optional)</Label>
              <Input
                id="pay-ref"
                value={payRef}
                onChange={e => setPayRef(e.target.value)}
                placeholder="Transaction ID or bank reference"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-notes">Notes</Label>
              <Textarea
                id="pay-notes"
                value={payNotes}
                onChange={e => setPayNotes(e.target.value)}
                rows={2}
              />
            </div>
          </form>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={isPaying}
              onClick={() => setPayOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" form="record-payment" disabled={isPaying}>
              {isPaying && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Payment
              <ShortcutHint keys={['Enter']} />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Void payment */}
      <Dialog
        open={!!voidPaymentId}
        onOpenChange={open => {
          if (!open) {
            setVoidPaymentId(null)
            setVoidPaymentReason('')
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Void Payment Entry</DialogTitle>
            <DialogDescription>
              Use only when money was never actually received (duplicate or
              mistyped entry). No refund record is created.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="void-pay-reason">Reason *</Label>
            <Textarea
              id="void-pay-reason"
              value={voidPaymentReason}
              onChange={e => setVoidPaymentReason(e.target.value)}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={isVoidingPayment}
              onClick={() => setVoidPaymentId(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={isVoidingPayment || !voidPaymentReason.trim()}
              onClick={() => {
                if (!voidPaymentId) return
                voidPayment({
                  restaurantId,
                  paymentId: voidPaymentId,
                  voidReason: voidPaymentReason.trim()
                })
              }}
            >
              {isVoidingPayment && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Void payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Refund payment */}
      <Dialog
        open={!!refundPaymentId}
        onOpenChange={open => {
          if (!open) {
            setRefundPaymentId(null)
            setRefundAmount('')
            setRefundReason('')
            setRefundRef('')
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Refund</DialogTitle>
            <DialogDescription>
              {refundTarget
                ? `Refundable remaining: ${formatCurrency(
                    currency,
                    refundTarget.refundableAmount
                  )}. The guest does not owe this amount again.`
                : 'Money returned against this payment. The guest does not owe it again.'}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="refund-method">Refund method</Label>
              <Select
                value={refundMethod}
                onValueChange={v => setRefundMethod(v as PaymentMethod)}
              >
                <SelectTrigger id="refund-method">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {METHODS.map(m => (
                    <SelectItem key={m} value={m}>
                      {PAYMENT_METHOD_LABELS[m]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="refund-amount">Amount</Label>
              <Input
                id="refund-amount"
                type="number"
                inputMode="decimal"
                step={moneyInputStep(currency)}
                value={refundAmount}
                onChange={e => setRefundAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="refund-reason">Reason *</Label>
              <Textarea
                id="refund-reason"
                value={refundReason}
                onChange={e => setRefundReason(e.target.value)}
                rows={2}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="refund-ref">Reference (optional)</Label>
              <Input
                id="refund-ref"
                value={refundRef}
                onChange={e => setRefundRef(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={isRefunding}
              onClick={() => setRefundPaymentId(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={isRefunding || !refundReason.trim()}
              onClick={() => {
                if (!refundPaymentId) return
                refundPayment({
                  restaurantId,
                  paymentId: refundPaymentId,
                  method: refundMethod,
                  amount: refundAmount,
                  reason: refundReason.trim(),
                  paymentReference: refundRef || null
                })
              }}
            >
              {isRefunding && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save refund
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Void invoice */}
      <Dialog open={voidInvoiceOpen} onOpenChange={setVoidInvoiceOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Void Invoice</DialogTitle>
            <DialogDescription>
              Orders on this invoice will be released so they can be re-invoiced
              or corrected. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="void-inv-reason">Reason *</Label>
            <Textarea
              id="void-inv-reason"
              value={voidReason}
              onChange={e => setVoidReason(e.target.value)}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={isVoidingInvoice}
              onClick={() => setVoidInvoiceOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={isVoidingInvoice || !voidReason.trim()}
              onClick={() =>
                voidInvoice({
                  restaurantId,
                  invoiceId,
                  voidReason: voidReason.trim()
                })
              }
            >
              {isVoidingInvoice && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Void invoice
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

const RETURN_DELAY_SECONDS = 5

/**
 * Counts down from `RETURN_DELAY_SECONDS`, then opens Live Sessions.
 * Unmounting it, through Stay Here or by leaving the page, stops the timer.
 */
function ReturnCountdown({
  href,
  onStay
}: {
  href: string
  onStay: () => void
}) {
  const router = useRouter()
  const [secondsLeft, setSecondsLeft] = useState(RETURN_DELAY_SECONDS)
  const goNowRef = useRef<HTMLAnchorElement>(null)

  // Closing the payment window drops focus, so put it where Enter leaves now.
  useEffect(() => goNowRef.current?.focus(), [])

  useEffect(() => {
    if (secondsLeft === 0) {
      router.push(href)
      return
    }
    const timer = setTimeout(() => setSecondsLeft(s => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [secondsLeft, href, router])

  return (
    <div className="border-success/25 bg-success/10 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3">
      {/* Screen readers hear the sentence once, not every tick. */}
      <p role="status" className="text-success text-sm font-medium">
        Invoice paid in full. Returning to Live Sessions in{' '}
        <span aria-hidden className="tabular-nums">
          {secondsLeft}s
        </span>
        <span className="sr-only">{RETURN_DELAY_SECONDS} seconds</span>.
      </p>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" onClick={onStay}>
          Stay Here
        </Button>
        <Button size="sm" asChild>
          <Link href={href} ref={goNowRef}>
            Go Now
          </Link>
        </Button>
      </div>
    </div>
  )
}
