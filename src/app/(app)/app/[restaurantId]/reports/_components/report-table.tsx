'use client'

import { DownloadIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '~/components/ui/button'
import { Skeleton } from '~/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow
} from '~/components/ui/table'
import { cn } from '~/lib/cn'
import { toCsv } from '~/lib/csv'
import { moneyString } from '~/lib/money'

/**
 * One column of a report, declared once and used for both the on-screen
 * table and the CSV export. `cell` renders for the screen, `csv` returns the
 * raw value written to the file, and `footer` renders in the totals row.
 */
export type ReportColumn<T> = {
  header: string
  align?: 'left' | 'right'
  cell: (row: T) => ReactNode
  csv: (row: T) => string | number | null
  footer?: ReactNode
}

/** Plain fixed-decimal amount for a CSV cell, at the currency scale. */
export function csvAmount(value: number, digits: number): string {
  return moneyString(value, digits)
}

type ReportTableProps<T> = {
  columns: ReportColumn<T>[]
  rows: T[]
  rowKey: (row: T) => string
  loading?: boolean
  empty: string
}

/** Report table with a totals footer, skeleton rows, and an empty state. */
export function ReportTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  empty
}: ReportTableProps<T>) {
  if (loading) {
    return (
      <div className="flex flex-col gap-2 px-6 py-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
    )
  }

  if (rows.length === 0) {
    return (
      <div className="text-muted-foreground px-6 py-10 text-center text-sm">
        {empty}
      </div>
    )
  }

  const hasFooter = columns.some(column => column.footer !== undefined)
  const alignClass = (column: ReportColumn<T>) =>
    column.align === 'right' ? 'text-right tabular-nums' : undefined

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map(column => (
              <TableHead key={column.header} className={alignClass(column)}>
                {column.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(row => (
            <TableRow key={rowKey(row)}>
              {columns.map(column => (
                <TableCell
                  key={column.header}
                  className={cn('max-w-64 truncate', alignClass(column))}
                >
                  {column.cell(row)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
        {hasFooter ? (
          <TableFooter>
            <TableRow>
              {columns.map(column => (
                <TableCell
                  key={column.header}
                  className={cn('font-semibold', alignClass(column))}
                >
                  {column.footer}
                </TableCell>
              ))}
            </TableRow>
          </TableFooter>
        ) : null}
      </Table>
    </div>
  )
}

type ExportCsvButtonProps<T> = {
  fileName: string
  columns: ReportColumn<T>[]
  rows: T[]
  disabled?: boolean
}

/** Download the report table as a CSV built from the same column definitions. */
export function ExportCsvButton<T extends object>({
  fileName,
  columns,
  rows,
  disabled
}: ExportCsvButtonProps<T>) {
  const download = () => {
    const csv = toCsv(
      columns.map(column => ({ label: column.header, value: column.csv })),
      rows
    )
    const url = URL.createObjectURL(
      new Blob([csv], { type: 'text/csv;charset=utf-8' })
    )
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = fileName
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled || rows.length === 0}
      onClick={download}
    >
      <DownloadIcon data-icon="inline-start" />
      Export CSV
    </Button>
  )
}
