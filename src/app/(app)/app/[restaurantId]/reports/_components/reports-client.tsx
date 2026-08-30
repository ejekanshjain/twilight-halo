'use client'

import { ColumnDef } from '@tanstack/react-table'
import { BarChart3 } from 'lucide-react'
import Link from 'next/link'
import { parseAsInteger, parseAsString, useQueryStates } from 'nuqs'
import { useMemo } from 'react'
import { DataTable } from '~/components/data-table'
import { PageHeading } from '~/components/page-heading'
import { reportMetas } from '~/lib/reports/registry'
import { useRestaurantContext } from '../../../_components/restaurant-context'

type ReportRow = (typeof reportMetas)[number]

/**
 * Reports index. Lists every report from the registry in a paginated,
 * searchable table; clicking a row goes to that report's page.
 *
 * The registry (`src/lib/reports/registry.ts`) is the single source of truth:
 * add a report there and it appears here automatically.
 */
export function ReportsClient() {
  const { id: restaurantId } = useRestaurantContext()
  const [queryState, setQueryState] = useQueryStates({
    page: parseAsInteger.withDefault(1),
    limit: parseAsInteger.withDefault(10),
    search: parseAsString
  })

  // Client-side pagination + search over the static registry array, mirroring
  // the manual-pagination shape the DataTable expects.
  const filtered = useMemo(() => {
    const q = (queryState.search ?? '').toLowerCase().trim()
    const rows = q
      ? reportMetas.filter(
          r =>
            r.title.toLowerCase().includes(q) ||
            r.description.toLowerCase().includes(q)
        )
      : reportMetas
    const start = (queryState.page - 1) * queryState.limit
    return {
      rows: rows.slice(start, start + queryState.limit),
      total: rows.length
    }
  }, [queryState.page, queryState.limit, queryState.search])

  const columns: ColumnDef<ReportRow>[] = [
    {
      accessorKey: 'title',
      header: 'Report',
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex items-center gap-3">
          <div className="bg-primary/10 text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
            <BarChart3 className="h-4 w-4" />
          </div>
          <div>
            <Link
              href={`/app/${restaurantId}/reports/${row.original.slug}`}
              className="text-primary font-medium hover:underline"
            >
              {row.original.title}
            </Link>
          </div>
        </div>
      )
    },
    {
      accessorKey: 'description',
      header: 'Description',
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {row.original.description}
        </span>
      )
    }
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Reports"
        description="Sales, tax, and payment insights for your restaurant."
        icon={BarChart3}
      />

      <DataTable
        columns={columns}
        data={filtered.rows}
        totalCount={filtered.total}
        manualPagination
        manualSorting
        enableSearch
        initialSearch={queryState.search ?? ''}
        searchPlaceholder="Search reports…"
        pageIndex={queryState.page - 1}
        pageSize={queryState.limit}
        onParamsChange={({ page, limit, search }) =>
          setQueryState({
            page: page ?? 1,
            limit: limit ?? 10,
            search: search ?? null
          })
        }
      />
    </div>
  )
}
