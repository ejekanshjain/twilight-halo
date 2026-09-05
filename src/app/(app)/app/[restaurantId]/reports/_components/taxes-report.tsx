'use client'

import {
  BadgePercentIcon,
  BanknoteIcon,
  FileTextIcon,
  ShieldOffIcon
} from 'lucide-react'
import { getTaxesReport } from '~/app/(app)/actions/reports'
import { ChartCard } from '~/components/dashboard/chart-card'
import {
  CategoryBars,
  chartColor,
  ChartSkeleton,
  TrendArea
} from '~/components/dashboard/charts'
import { formatNumber } from '~/components/dashboard/format'
import { StatCard } from '~/components/dashboard/stat-card'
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

type TaxRateRow = NonNullable<
  Awaited<ReturnType<typeof getTaxesReport>>['data']
>['rows'][number]

export function TaxesReport() {
  const report = useReport('taxes', getTaxesReport)
  const { data, loading, currencyCode } = report
  const money = (value: number) => formatCurrency(currencyCode, value)
  const moneyCompact = (value: number) =>
    formatCurrencyCompact(currencyCode, value)
  const digits = currencyDigits(currencyCode)
  const fixed = (value: number) => csvAmount(value, digits)

  const rows = data?.rows ?? []
  const totals = data?.totals

  const columns: ReportColumn<TaxRateRow>[] = [
    {
      header: 'Tax',
      cell: row => <span className="font-medium">{row.name}</span>,
      csv: row => row.name,
      footer: 'Total'
    },
    {
      header: 'Rate',
      align: 'right',
      cell: row => `${row.rate}%`,
      csv: row => row.rate
    },
    {
      header: 'Invoices',
      align: 'right',
      cell: row => formatNumber(row.invoices),
      csv: row => row.invoices
    },
    {
      header: 'Taxable amount',
      align: 'right',
      cell: row => money(row.taxable),
      csv: row => fixed(row.taxable)
    },
    {
      header: 'Tax collected',
      align: 'right',
      cell: row => money(row.tax),
      csv: row => fixed(row.tax),
      footer: money(totals?.tax ?? 0)
    }
  ]

  return (
    <ReportFrame {...report} onRetry={() => void report.refetch()}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Tax collected"
          value={money(totals?.tax ?? 0)}
          hint="on issued invoices"
          icon={BadgePercentIcon}
          loading={loading}
        />
        <StatCard
          label="Taxable sales"
          value={money(totals?.taxableSales ?? 0)}
          hint="net of tax"
          icon={BanknoteIcon}
          loading={loading}
        />
        <StatCard
          label="Non-taxable sales"
          value={money(totals?.nonTaxableSales ?? 0)}
          icon={ShieldOffIcon}
          loading={loading}
        />
        <StatCard
          label="Invoices issued"
          value={formatNumber(totals?.invoices ?? 0)}
          hint={`${money(totals?.invoiced ?? 0)} invoiced`}
          icon={FileTextIcon}
          loading={loading}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="Tax collected" description="By invoice date">
          {loading ? (
            <ChartSkeleton />
          ) : (
            <TrendArea
              data={data?.series ?? []}
              dataKey="value"
              label="Tax"
              color={chartColor(2)}
              valueFormatter={moneyCompact}
            />
          )}
        </ChartCard>

        <ChartCard title="Tax by rate" description="Tax collected per rate">
          {loading ? (
            <ChartSkeleton />
          ) : (
            <CategoryBars
              data={rows.map(row => ({
                label: `${row.name} ${row.rate}%`,
                value: row.tax
              }))}
              color={chartColor(4)}
              valueFormatter={money}
            />
          )}
        </ChartCard>
      </div>

      <ChartCard
        title="Tax summary"
        description="One row per tax rate, as printed on your invoices. Voided invoices are excluded."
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
          rowKey={row => `${row.name}:${row.rate}`}
          loading={loading}
          empty="No tax was charged on invoices in this range"
        />
      </ChartCard>
    </ReportFrame>
  )
}
