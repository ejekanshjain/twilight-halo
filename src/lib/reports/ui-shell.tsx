'use client'

import { Download, Inbox } from 'lucide-react'
import { ChartCard } from '~/components/dashboard/chart-card'
import {
  CategoryBars,
  CategoryDonut,
  chartColor,
  ChartSkeleton,
  prettyLabel,
  TrendArea
} from '~/components/dashboard/charts'
import { DateRangePicker } from '~/components/dashboard/date-range-picker'
import { StatCard } from '~/components/dashboard/stat-card'
import { Button } from '~/components/ui/button'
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
import { downloadCsv } from './csv-client'
import type { ReportChart, ReportData, ReportTable } from './types'

function ReportChartCard({
  chart,
  index
}: {
  chart: ReportChart
  index: number
}) {
  const { type, title, description, data, valueFormatter } = chart
  return (
    <ChartCard title={title} description={description}>
      {type === 'area' ? (
        <TrendArea
          data={(data as { date: string; value: number }[]).map(d => ({
            date: d.date,
            value: d.value
          }))}
          dataKey="value"
          label={title}
          color={chartColor(index)}
          valueFormatter={valueFormatter}
        />
      ) : type === 'bars' ? (
        <CategoryBars
          data={(data as { label: string; value: number }[]).map(d => ({
            label: d.label,
            value: d.value
          }))}
          color={chartColor(index)}
          valueFormatter={valueFormatter}
        />
      ) : (
        <CategoryDonut
          data={(data as { label: string; value: number }[]).map(d => ({
            label: prettyLabel(d.label),
            value: d.value
          }))}
        />
      )}
    </ChartCard>
  )
}

function ReportTableCard({ table }: { table: ReportTable }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{table.title}</CardTitle>
        {table.description ? (
          <CardDescription>{table.description}</CardDescription>
        ) : null}
      </CardHeader>
      <CardContent>
        {table.rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No data for this period
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                {table.headers.map(h => (
                  <TableHead key={h}>{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {table.rows.map((cells, ri) => (
                <TableRow key={ri}>
                  {cells.map((cell, ci) => (
                    <TableCell key={ci} className="max-w-50 truncate">
                      {cell}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}

/**
 * The shared report page shell. Every report renders through this component:
 * the same header (title, description, date-range picker, CSV export), the
 * same KPI grid, the same chart + table grid. Only the data changes.
 */
export function ReportPage({
  report,
  data,
  isLoading,
  fromISO,
  toISO,
  timezone
}: {
  report: { title: string; description: string }
  data?: ReportData
  isLoading: boolean
  fromISO: string
  toISO: string
  timezone: string
}) {
  const canSeeFinancials = data?.canSeeFinancials ?? true
  const kpis = data?.kpis ?? []
  const charts = data?.charts ?? []
  const tables = data?.tables ?? []
  const csv = data?.csv

  // A report has data when any KPI is non-zero or any chart/table row exists.
  const hasData =
    kpis.some(k => {
      const raw = k.value.replace(/[^\d.-]/g, '')
      return raw !== '' && Number(raw) !== 0
    }) ||
    charts.some(
      c =>
        Array.isArray(c.data) &&
        c.data.length > 0 &&
        c.data.some(d => Number(d.value) !== 0)
    ) ||
    tables.some(t => t.rows.length > 0)

  const exportCsv = () => {
    if (!csv) return
    downloadCsv(
      `${report.title.toLowerCase().replace(/\s+/g, '-')}-${fromISO.slice(0, 10)}-to-${toISO.slice(0, 10)}.csv`,
      csv.headers,
      csv.rows
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{report.title}</h1>
          <p className="text-muted-foreground text-sm">{report.description}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-2">
            {canSeeFinancials && csv ? (
              <Button size="sm" variant="outline" onClick={exportCsv}>
                <Download className="size-4" />
                Download CSV
              </Button>
            ) : null}
            <DateRangePicker timeZone={timezone} />
          </div>
          {csv?.description ? (
            <p className="text-muted-foreground text-xs">{csv.description}</p>
          ) : null}
        </div>
      </div>

      {!isLoading && !hasData ? (
        <div className="flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed py-16">
          <Inbox className="text-muted-foreground/40 size-10" />
          <p className="text-muted-foreground text-sm">
            No data for this period.
          </p>
          <p className="text-muted-foreground/70 text-xs">
            Try a different date range or check back after more orders.
          </p>
        </div>
      ) : (
        <>
          {canSeeFinancials ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {kpis.map(kpi => (
                <StatCard
                  key={kpi.label}
                  label={kpi.label}
                  value={kpi.value}
                  delta={kpi.delta}
                  hint={kpi.hint}
                  loading={isLoading}
                />
              ))}
            </div>
          ) : null}

          {charts.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {charts.map((chart, i) => (
                <div key={chart.title}>
                  {isLoading ? (
                    <ChartSkeleton />
                  ) : (
                    <ReportChartCard chart={chart} index={i} />
                  )}
                </div>
              ))}
            </div>
          ) : null}

          {tables.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {tables.map(table => (
                <ReportTableCard key={table.title} table={table} />
              ))}
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}
