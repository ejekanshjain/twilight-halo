'use client'

import { BanknoteIcon, LayersIcon, UtensilsCrossedIcon } from 'lucide-react'
import { getItemsReport } from '~/app/(app)/actions/reports'
import { ChartCard } from '~/components/dashboard/chart-card'
import {
  CategoryBars,
  CategoryDonut,
  chartColor,
  ChartSkeleton
} from '~/components/dashboard/charts'
import { formatNumber } from '~/components/dashboard/format'
import { StatCard } from '~/components/dashboard/stat-card'
import { currencyDigits } from '~/lib/currency'
import { formatCurrency } from '~/lib/format-currency'
import { ReportFrame } from './report-frame'
import {
  csvAmount,
  ExportCsvButton,
  ReportTable,
  type ReportColumn
} from './report-table'
import { useReport } from './use-report'

type ItemRow = NonNullable<
  Awaited<ReturnType<typeof getItemsReport>>['data']
>['rows'][number]

const TOP_ITEMS = 10

export function ItemsReport() {
  const report = useReport('items', getItemsReport)
  const { data, loading, currencyCode } = report
  const money = (value: number) => formatCurrency(currencyCode, value)
  const digits = currencyDigits(currencyCode)
  const fixed = (value: number) => csvAmount(value, digits)

  const rows = data?.rows ?? []
  const totals = data?.totals

  const columns: ReportColumn<ItemRow>[] = [
    {
      header: 'Item',
      cell: row => <span className="font-medium">{row.name}</span>,
      csv: row => row.name,
      footer: 'Total'
    },
    {
      header: 'Category',
      cell: row => row.category,
      csv: row => row.category
    },
    {
      header: 'Qty sold',
      align: 'right',
      cell: row => formatNumber(row.quantity),
      csv: row => row.quantity,
      footer: formatNumber(totals?.quantity ?? 0)
    },
    {
      header: 'Orders',
      align: 'right',
      cell: row => formatNumber(row.orders),
      csv: row => row.orders
    },
    {
      header: 'Gross sales',
      align: 'right',
      cell: row => money(row.gross),
      csv: row => fixed(row.gross)
    },
    {
      header: 'Discounts',
      align: 'right',
      cell: row => money(row.discounts),
      csv: row => fixed(row.discounts)
    },
    {
      header: 'Net sales',
      align: 'right',
      cell: row => money(row.net),
      csv: row => fixed(row.net),
      footer: money(totals?.net ?? 0)
    }
  ]

  return (
    <ReportFrame {...report} onRetry={() => void report.refetch()}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Items sold"
          value={formatNumber(totals?.quantity ?? 0)}
          hint="units across completed orders"
          icon={UtensilsCrossedIcon}
          loading={loading}
        />
        <StatCard
          label="Distinct items"
          value={formatNumber(totals?.items ?? 0)}
          icon={LayersIcon}
          loading={loading}
        />
        <StatCard
          label="Net item sales"
          value={money(totals?.net ?? 0)}
          hint="after discounts, including tax"
          icon={BanknoteIcon}
          loading={loading}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title="Top items"
          description={`Top ${TOP_ITEMS} items by net sales`}
        >
          {loading ? (
            <ChartSkeleton />
          ) : (
            <CategoryBars
              data={rows.slice(0, TOP_ITEMS).map(row => ({
                label: row.name,
                value: row.net
              }))}
              color={chartColor(3)}
              valueFormatter={money}
            />
          )}
        </ChartCard>

        <ChartCard
          title="Sales by category"
          description="Category share of net item sales"
        >
          {loading ? (
            <ChartSkeleton />
          ) : (
            <CategoryDonut
              data={(data?.byCategory ?? []).map(entry => ({
                label: entry.category,
                value: entry.net
              }))}
            />
          )}
        </ChartCard>
      </div>

      <ChartCard
        title="All items"
        description="Every item sold in the range, best sellers first"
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
          rowKey={row => `${row.category}:${row.name}`}
          loading={loading}
          empty="No items sold in this range"
        />
      </ChartCard>
    </ReportFrame>
  )
}
