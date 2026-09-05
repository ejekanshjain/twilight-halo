'use client'

import {
  BanknoteIcon,
  ClockIcon,
  RotateCcwIcon,
  WalletIcon
} from 'lucide-react'
import { getPaymentsReport } from '~/app/(app)/actions/reports'
import { ChartCard } from '~/components/dashboard/chart-card'
import {
  CategoryDonut,
  chartColor,
  ChartSkeleton,
  TrendArea
} from '~/components/dashboard/charts'
import { formatNumber } from '~/components/dashboard/format'
import { StatCard } from '~/components/dashboard/stat-card'
import { PAYMENT_METHOD_LABELS } from '~/lib/billing-domain'
import { currencyDigits } from '~/lib/currency'
import { formatCurrency, formatCurrencyCompact } from '~/lib/format-currency'
import { ReportFrame } from './report-frame'
import {
  csvAmount,
  ExportCsvButton,
  ReportTable,
  type ReportColumn
} from './report-table'
import { useReport } from './use-report'

type PaymentMethodRow = NonNullable<
  Awaited<ReturnType<typeof getPaymentsReport>>['data']
>['rows'][number]

export function PaymentsReport() {
  const report = useReport('payments', getPaymentsReport)
  const { data, loading, currencyCode } = report
  const money = (value: number) => formatCurrency(currencyCode, value)
  const moneyCompact = (value: number) =>
    formatCurrencyCompact(currencyCode, value)
  const digits = currencyDigits(currencyCode)
  const fixed = (value: number) => csvAmount(value, digits)

  const rows = data?.rows ?? []
  const totals = data?.totals

  const columns: ReportColumn<PaymentMethodRow>[] = [
    {
      header: 'Method',
      cell: row => (
        <span className="font-medium">{PAYMENT_METHOD_LABELS[row.method]}</span>
      ),
      csv: row => PAYMENT_METHOD_LABELS[row.method],
      footer: 'Total'
    },
    {
      header: 'Payments',
      align: 'right',
      cell: row => formatNumber(row.payments),
      csv: row => row.payments,
      footer: formatNumber(totals?.payments ?? 0)
    },
    {
      header: 'Collected',
      align: 'right',
      cell: row => money(row.collected),
      csv: row => fixed(row.collected),
      footer: money(totals?.collected ?? 0)
    },
    {
      header: 'Refunds',
      align: 'right',
      cell: row => formatNumber(row.refunds),
      csv: row => row.refunds,
      footer: formatNumber(totals?.refunds ?? 0)
    },
    {
      header: 'Refunded',
      align: 'right',
      cell: row => money(row.refunded),
      csv: row => fixed(row.refunded),
      footer: money(totals?.refunded ?? 0)
    },
    {
      header: 'Net',
      align: 'right',
      cell: row => money(row.net),
      csv: row => fixed(row.net),
      footer: money(totals?.net ?? 0)
    }
  ]

  return (
    <ReportFrame {...report} onRetry={() => void report.refetch()}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Collected"
          value={money(totals?.collected ?? 0)}
          hint={`${formatNumber(totals?.payments ?? 0)} payments`}
          icon={BanknoteIcon}
          loading={loading}
        />
        <StatCard
          label="Refunded"
          value={money(totals?.refunded ?? 0)}
          hint={`${formatNumber(totals?.refunds ?? 0)} refunds`}
          icon={RotateCcwIcon}
          loading={loading}
        />
        <StatCard
          label="Net received"
          value={money(totals?.net ?? 0)}
          hint="collected minus refunded"
          icon={WalletIcon}
          loading={loading}
        />
        <StatCard
          label="Outstanding"
          value={money(totals?.outstanding ?? 0)}
          hint="due on invoices issued in range"
          icon={ClockIcon}
          loading={loading}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard
          title="Collected"
          description="Payments received by date"
          className="lg:col-span-2"
        >
          {loading ? (
            <ChartSkeleton />
          ) : (
            <TrendArea
              data={data?.series ?? []}
              dataKey="value"
              label="Collected"
              color={chartColor(1)}
              valueFormatter={moneyCompact}
            />
          )}
        </ChartCard>

        <ChartCard title="By method" description="Share of money collected">
          {loading ? (
            <ChartSkeleton />
          ) : (
            <CategoryDonut
              data={rows.map(row => ({
                label: PAYMENT_METHOD_LABELS[row.method],
                value: row.collected
              }))}
            />
          )}
        </ChartCard>
      </div>

      <ChartCard
        title="Payments by method"
        description="Money received and refunded through each method. Voided payments are excluded."
        contentClassName="px-0 sm:px-0"
        action={
          <ExportCsvButton
            fileName={report.exportFileName}
            columns={columns}
            rows={rows}
            disabled={loading}
          />
        }
      >
        <ReportTable
          columns={columns}
          rows={rows}
          rowKey={row => row.method}
          loading={loading}
          empty="No payments or refunds in this range"
        />
      </ChartCard>
    </ReportFrame>
  )
}
