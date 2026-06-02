'use client'

import type { ReactNode } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  XAxis,
  YAxis
} from 'recharts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig
} from '~/components/ui/chart'
import { Skeleton } from '~/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '~/components/ui/table'
import { formatDateLabel } from './format'

const PALETTE_COLORS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)'
] as const

/** Cycle through the chart palette, always returning a defined color. */
export function chartColor(index: number): string {
  return PALETTE_COLORS[index % PALETTE_COLORS.length] as string
}

/** Title-case an enum value like `in_progress` → `In Progress`. */
export function prettyLabel(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}

export function ChartSkeleton() {
  return <Skeleton className="h-60 w-full" />
}

export function EmptyChart() {
  return (
    <div className="text-muted-foreground flex h-60 items-center justify-center text-sm">
      No data for this period
    </div>
  )
}

type SeriesProps = {
  data: Array<Record<string, string | number>>
  dataKey: string
  label: string
  color: string
  xKey?: string
  valueFormatter?: (value: number) => string
  labelFormatter?: (value: unknown) => string
}

/** Filled area chart over a time/x axis. */
export function TrendArea({
  data,
  dataKey,
  label,
  color,
  xKey = 'date',
  valueFormatter,
  labelFormatter = v => formatDateLabel(String(v))
}: SeriesProps) {
  const config = { [dataKey]: { label, color } } satisfies ChartConfig
  return (
    <ChartContainer config={config} className="aspect-auto h-60 w-full">
      <AreaChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey={xKey}
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={28}
          tickFormatter={v => labelFormatter(v)}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={44}
          allowDecimals={false}
          tickFormatter={valueFormatter}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={v => labelFormatter(v)}
              formatter={
                valueFormatter
                  ? value => valueFormatter(Number(value))
                  : undefined
              }
            />
          }
        />
        <Area
          dataKey={dataKey}
          name={label}
          type="monotone"
          stroke={`var(--color-${dataKey})`}
          fill={`var(--color-${dataKey})`}
          fillOpacity={0.15}
          strokeWidth={2}
        />
      </AreaChart>
    </ChartContainer>
  )
}

/** Vertical bar chart over a time/x axis. */
export function TimeBars({
  data,
  dataKey,
  label,
  color,
  xKey = 'date',
  valueFormatter,
  labelFormatter = v => formatDateLabel(String(v))
}: SeriesProps) {
  const config = { [dataKey]: { label, color } } satisfies ChartConfig
  return (
    <ChartContainer config={config} className="aspect-auto h-60 w-full">
      <BarChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey={xKey}
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={20}
          tickFormatter={v => labelFormatter(v)}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={44}
          allowDecimals={false}
          tickFormatter={valueFormatter}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={v => labelFormatter(v)}
              formatter={
                valueFormatter
                  ? value => valueFormatter(Number(value))
                  : undefined
              }
            />
          }
        />
        <Bar dataKey={dataKey} fill={`var(--color-${dataKey})`} radius={4} />
      </BarChart>
    </ChartContainer>
  )
}

/** Horizontal bars for ranked categories. */
export function CategoryBars({
  data,
  color,
  valueFormatter
}: {
  data: Array<{ label: string; value: number }>
  color: string
  valueFormatter?: (value: number) => string
}) {
  if (data.length === 0) return <EmptyChart />
  const config = { value: { label: 'Value', color } } satisfies ChartConfig
  return (
    <ChartContainer config={config} className="aspect-auto h-60 w-full">
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
        <CartesianGrid horizontal={false} />
        <YAxis
          dataKey="label"
          type="category"
          tickLine={false}
          axisLine={false}
          width={120}
          tickFormatter={(v: string) =>
            v.length > 16 ? `${v.slice(0, 15)}…` : v
          }
        />
        <XAxis type="number" hide allowDecimals={false} />
        <ChartTooltip
          content={
            <ChartTooltipContent
              hideLabel
              formatter={
                valueFormatter
                  ? value => valueFormatter(Number(value))
                  : undefined
              }
            />
          }
        />
        <Bar dataKey="value" fill="var(--color-value)" radius={4} />
      </BarChart>
    </ChartContainer>
  )
}

/** Donut with an inline legend for status/category breakdowns. */
export function CategoryDonut({
  data
}: {
  data: Array<{ label: string; value: number }>
}) {
  if (data.length === 0 || data.every(d => d.value === 0)) return <EmptyChart />
  return (
    <div className="flex flex-col items-center gap-4">
      <ChartContainer config={{}} className="mx-auto aspect-square h-50">
        <PieChart>
          <ChartTooltip content={<ChartTooltipContent hideLabel />} />
          <Pie
            data={data}
            dataKey="value"
            nameKey="label"
            innerRadius={50}
            strokeWidth={2}
          >
            {data.map((_, i) => (
              <Cell key={i} fill={chartColor(i)} />
            ))}
          </Pie>
        </PieChart>
      </ChartContainer>
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1">
        {data.map((d, i) => (
          <div key={d.label} className="flex items-center gap-1.5 text-xs">
            <span
              className="size-2.5 shrink-0 rounded-xs"
              style={{ backgroundColor: chartColor(i) }}
            />
            <span className="text-muted-foreground">{d.label}</span>
            <span className="font-medium tabular-nums">{d.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Compact recent-activity table with loading + empty states. */
export function RecentTable({
  head,
  rows,
  loading,
  empty
}: {
  head: string[]
  rows: ReactNode[][]
  loading?: boolean
  empty: string
}) {
  if (loading) {
    return (
      <div className="flex flex-col gap-2 px-6 py-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
    )
  }
  if (rows.length === 0) {
    return (
      <div className="text-muted-foreground px-6 py-8 text-center text-sm">
        {empty}
      </div>
    )
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {head.map(h => (
            <TableHead key={h}>{h}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((cells, ri) => (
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
  )
}
