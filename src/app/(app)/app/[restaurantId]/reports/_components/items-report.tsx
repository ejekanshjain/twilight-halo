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
import { MAX_REPORT_ROWS } from '~/lib/constants'
import { formatCurrency } from '~/lib/format-currency'
import { chartValue, ReportFrame } from './report-frame'
import { ExportCsvButton, ReportTable, type ReportColumn } from './report-table'
import { useReport } from './use-report'

type ItemRow = NonNullable<
  Awaited<ReturnType<typeof getItemsReport>>['data']
>['rows'][number]

const TOP_ITEMS = 10

export function ItemsReport() {
  const report = useReport('items', getItemsReport)
  const { data, loading, currencyCode } = report
  const money = (value: string) => formatCurrency(currencyCode, value)

  const rows = data?.rows ?? []
  const totals = data?.totals
  // The server caps the row list; the distinct count is taken before the cap.
  const truncated = rows.length < (totals?.items ?? 0)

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
      csv: row => row.gross
    },
    {
      header: 'Discounts',
      align: 'right',
      cell: row => money(row.discounts),
      csv: row => row.discounts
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
          value={money(totals?.net ?? '0')}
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
                value: chartValue(row.net)
              }))}
              color={chartColor(3)}
              valueFormatter={value => formatCurrency(currencyCode, value)}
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
                value: chartValue(entry.net)
              }))}
            />
          )}
        </ChartCard>
      </div>

      <ChartCard
        title="All items"
        description={
          truncated
            ? `Top ${formatNumber(MAX_REPORT_ROWS)} of ${formatNumber(totals?.items ?? 0)} items by net sales. Narrow the date range to see every item.`
            : 'Every item sold in the range, best sellers first'
        }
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
