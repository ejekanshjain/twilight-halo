'use client'

import { Loader2, Plus, TableProperties } from 'lucide-react'
import { use } from 'react'
import { ErrorDisplay } from '~/components/error'
import { PageHeading } from '~/components/page-heading'
import { Button } from '~/components/ui/button'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { getTablesAction } from '../../../actions/tables'
import { TableList } from './_components/table-list'
import { UpsertTableDialog } from './_components/upsert-table-dialog'

export default function TablesPage(props: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = use(props.params)

  const { data, isLoading } = useSafeActionQuery(
    `tables-${restaurantId}`,
    getTablesAction,
    restaurantId
  )

  const tables = data?.tables || []
  const restaurant = data?.restaurant
  const hasTables = tables.length > 0

  return (
    <div className="flex flex-col gap-8">
      <PageHeading
        title="Tables"
        description="Manage your restaurant tables, their capacity, and availability."
        icon={TableProperties}
      >
        <UpsertTableDialog restaurantId={restaurantId}>
          <Button size="sm">
            <Plus className="mr-2 h-4 w-4" />
            Add Table
          </Button>
        </UpsertTableDialog>
      </PageHeading>

      {isLoading ? (
        <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-gray-200 bg-white/50">
          <Loader2 className="text-muted-foreground h-8 w-8 animate-spin" />
        </div>
      ) : hasTables ? (
        <TableList
          restaurantId={restaurantId}
          restaurant={restaurant}
          initialData={tables}
        />
      ) : (
        <div className="rounded-xl border border-dashed border-gray-200 bg-white/50 py-12">
          <ErrorDisplay
            title="No Tables Found"
            message="You haven't added any tables to your restaurant yet."
            icon={TableProperties}
          />
        </div>
      )}
    </div>
  )
}
