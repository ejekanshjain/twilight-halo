'use client'

import { ArmchairIcon, BanknoteIcon, ShoppingBagIcon } from 'lucide-react'
import { getTablesReport } from '~/app/(app)/actions/reports'
import { ChartCard } from '~/components/dashboard/chart-card'
import {
  CategoryBars,
  chartColor,
  ChartSkeleton
} from '~/components/dashboard/charts'
import { formatNumber } from '~/components/dashboard/format'
import { StatCard } from '~/components/dashboard/stat-card'
import { Badge } from '~/components/ui/badge'
import { currencyDigits } from '~/lib/currency'
import { formatCurrency } from '~/lib/format-currency'
import { moneyGt } from '~/lib/money'
import { chartValue, ReportFrame } from './report-frame'
import { ExportCsvButton, ReportTable, type ReportColumn } from './report-table'
import { useReport } from './use-report'

type TableRow = NonNullable<
  Awaited<ReturnType<typeof getTablesReport>>['data']
>['rows'][number]

const TOP_TABLES = 10

export function TablesReport() {
  const report = useReport('tables', getTablesReport)
  const { data, loading, currencyCode } = report
  const money = (value: string) => formatCurrency(currencyCode, value)
  const digits = currencyDigits(currencyCode)

  const rows = data?.rows ?? []
  const totals = data?.totals

  const columns: ReportColumn<TableRow>[] = [
    {
      header: 'Table',
      cell: row => (
        <span className="inline-flex items-center gap-2">
          <span className="font-medium">{row.name}</span>
          {row.isActive ? null : <Badge variant="outline">Inactive</Badge>}
        </span>
      ),
      csv: row => row.name,
      footer: 'Total'
    },
    {
      header: 'Sessions',
      align: 'right',
      cell: row => formatNumber(row.sessions),
      csv: row => row.sessions,
      footer: formatNumber(totals?.sessions ?? 0)
    },
    {
      header: 'Orders',
      align: 'right',
      cell: row => formatNumber(row.orders),
      csv: row => row.orders,
      footer: formatNumber(totals?.orders ?? 0)
    },
    {
      header: 'Avg order value',
      align: 'right',
      cell: row => money(row.averageOrderValue),
      csv: row => row.averageOrderValue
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
          label="Sessions"
          value={formatNumber(totals?.sessions ?? 0)}
          hint="table visits started in range"
          icon={ArmchairIcon}
          loading={loading}
        />
        <StatCard
          label="Completed orders"
          value={formatNumber(totals?.orders ?? 0)}
          icon={ShoppingBagIcon}
          loading={loading}
        />
        <StatCard
          label="Net sales"
          value={money(totals?.net ?? '0')}
          icon={BanknoteIcon}
          loading={loading}
        />
      </div>

      <ChartCard
        title="Top tables"
        description={`Top ${TOP_TABLES} tables by net sales`}
      >
        {loading ? (
          <ChartSkeleton />
        ) : (
          <CategoryBars
            data={rows
              .filter(row => moneyGt(row.net, 0, digits))
              .slice(0, TOP_TABLES)
              .map(row => ({ label: row.name, value: chartValue(row.net) }))}
            color={chartColor(0)}
            valueFormatter={value => formatCurrency(currencyCode, value)}
          />
        )}
      </ChartCard>

      <ChartCard
        title="All tables"
        description="Sessions, completed orders, and net sales per table"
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
          rowKey={row => row.id}
          loading={loading}
          empty="No tables yet"
        />
      </ChartCard>
    </ReportFrame>
  )
}
