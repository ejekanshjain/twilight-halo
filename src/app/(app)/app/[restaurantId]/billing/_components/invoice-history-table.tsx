'use client'

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '~/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '~/components/ui/table'
import { formatDate } from '~/lib/format-date'

type Invoice = {
  id: string
  invoiceNumber: string
  status: string
  totalAmountInSmallestUnit: number
  currencyCode: string
  paidAt: Date | null
  createdAt: Date
  plan: { name: string } | null
  price: { cycle: string } | null
}

function formatAmount(amountInSmallest: number, currency: string) {
  const amount = amountInSmallest / 100
  return `${currency} ${amount.toFixed(2)}`
}

export function InvoiceHistoryTable({ invoices }: { invoices: Invoice[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Invoice history</CardTitle>
        <CardDescription>
          Receipts for your subscription payments.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {invoices.length === 0 ? (
          <p className="text-muted-foreground text-sm">No invoices yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map(inv => (
                <TableRow key={inv.id}>
                  <TableCell className="font-mono text-xs">
                    {inv.invoiceNumber}
                  </TableCell>
                  <TableCell>
                    {inv.plan?.name}{' '}
                    {inv.price?.cycle ? (
                      <span className="text-muted-foreground">
                        ({inv.price.cycle})
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    {formatAmount(
                      inv.totalAmountInSmallestUnit,
                      inv.currencyCode
                    )}
                  </TableCell>
                  <TableCell className="capitalize">{inv.status}</TableCell>
                  <TableCell>
                    {formatDate(inv.paidAt ?? inv.createdAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
