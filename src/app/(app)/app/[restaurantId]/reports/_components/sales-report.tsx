'use client'

import {
  BanknoteIcon,
  HandCoinsIcon,
  PercentIcon,
  ReceiptIcon,
  ShoppingBagIcon,
  XCircleIcon
} from 'lucide-react'
import { getSalesReport } from '~/app/(app)/actions/reports'
import { ChartCard } from '~/components/dashboard/chart-card'
import {
  CategoryDonut,
  chartColor,
  ChartSkeleton,
  TrendArea
} from '~/components/dashboard/charts'
import { formatDateLabel, formatNumber } from '~/components/dashboard/format'
import { StatCard } from '~/components/dashboard/stat-card'
import { formatCurrency, formatCurrencyCompact } from '~/lib/format-currency'
import { salesOrderSourceLabel } from '~/lib/sales-order-source'
import { chartValue, isWeeklySeries, ReportFrame } from './report-frame'
import { ExportCsvButton, ReportTable, type ReportColumn } from './report-table'
import { useReport } from './use-report'

type SalesRow = NonNullable<
  Awaited<ReturnType<typeof getSalesReport>>['data']
>['rows'][number]

export function SalesReport() {
  const report = useReport('sales', getSalesReport)
  const { data, loading, currencyCode } = report
  const money = (value: string) => formatCurrency(currencyCode, value)
  const moneyCompact = (value: number) =>
    formatCurrencyCompact(currencyCode, value)

  const rows = data?.rows ?? []
  const totals = data?.totals
  const weekly = isWeeklySeries(rows.map(row => row.bucket))

  const columns: ReportColumn<SalesRow>[] = [
    {
      header: weekly ? 'Week starting' : 'Day',
      cell: row => formatDateLabel(row.bucket),
      csv: row => row.bucket,
      footer: 'Total'
    },
    {
      header: 'Orders',
      align: 'right',
      cell: row => formatNumber(row.orders),
      csv: row => row.orders,
      footer: formatNumber(totals?.orders ?? 0)
    },
    {
      header: 'Gross sales',
      align: 'right',
      cell: row => money(row.gross),
      csv: row => row.gross,
      footer: money(totals?.gross ?? '0')
    },
    {
      header: 'Discounts',
      align: 'right',
      cell: row => money(row.discounts),
      csv: row => row.discounts,
      footer: money(totals?.discounts ?? '0')
    },
    {
      header: 'Charges',
      align: 'right',
      cell: row => money(row.charges),
      csv: row => row.charges,
      footer: money(totals?.charges ?? '0')
    },
    {
      header: 'Tax',
      align: 'right',
      cell: row => money(row.tax),
      csv: row => row.tax,
      footer: money(totals?.tax ?? '0')
    },
    {
      header: 'Net sales',
      align: 'right',
      cell: row => money(row.net),
      csv: row => row.net,
      footer: money(totals?.net ?? '0')
    }
  ]

  return (
    <ReportFrame {...report} onRetry={() => void report.refetch()}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Net sales"
          value={money(totals?.net ?? '0')}
          delta={data?.deltas.net}
          hint="vs previous period"
          icon={BanknoteIcon}
          loading={loading}
        />
        <StatCard
          label="Completed orders"
          value={formatNumber(totals?.orders ?? 0)}
          delta={data?.deltas.orders}
          hint="vs previous period"
          icon={ShoppingBagIcon}
          loading={loading}
        />
        <StatCard
          label="Avg order value"
          value={money(totals?.averageOrderValue ?? '0')}
          icon={ReceiptIcon}
          loading={loading}
        />
        <StatCard
          label="Discounts"
          value={money(totals?.discounts ?? '0')}
          icon={PercentIcon}
          loading={loading}
        />
        <StatCard
          label="Charges"
          value={money(totals?.charges ?? '0')}
          hint="service charges and fees"
          icon={HandCoinsIcon}
          loading={loading}
        />
        <StatCard
          label="Cancelled orders"
          value={formatNumber(totals?.cancelledOrders ?? 0)}
          icon={XCircleIcon}
          loading={loading}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard
          title="Net sales"
          description="Completed-order sales over time"
          className="lg:col-span-2"
        >
          {loading ? (
            <ChartSkeleton />
          ) : (
            <TrendArea
              data={rows.map(row => ({
                date: row.bucket,
                value: chartValue(row.net)
              }))}
              dataKey="value"
              label="Net sales"
              color={chartColor(0)}
              valueFormatter={moneyCompact}
            />
          )}
        </ChartCard>

        <ChartCard title="Order source" description="Net sales by who ordered">
          {loading ? (
            <ChartSkeleton />
          ) : (
            <CategoryDonut
              data={(data?.bySource ?? []).map(entry => ({
                label: salesOrderSourceLabel(entry.source),
                value: chartValue(entry.net)
              }))}
            />
          )}
        </ChartCard>
      </div>

      <ChartCard
        title="Sales by period"
        description="Gross sales, discounts, charges, tax, and net sales for each period"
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
          rowKey={row => row.bucket}
          loading={loading}
          empty="No completed orders in this range"
        />
      </ChartCard>
    </ReportFrame>
  )
}
