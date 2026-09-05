'use client'

import { BarChart3 } from 'lucide-react'
import { parseAsStringLiteral, useQueryState } from 'nuqs'
import { DateRangePicker } from '~/components/dashboard/date-range-picker'
import { PageHeading } from '~/components/page-heading'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '~/components/ui/tabs'
import { useRestaurantContext } from '../../../_components/restaurant-context'
import { ItemsReport } from './items-report'
import { PaymentsReport } from './payments-report'
import { SalesReport } from './sales-report'
import { TablesReport } from './tables-report'
import { TaxesReport } from './taxes-report'

const REPORTS = [
  { key: 'sales', title: 'Sales', component: SalesReport },
  { key: 'items', title: 'Items', component: ItemsReport },
  { key: 'taxes', title: 'Taxes', component: TaxesReport },
  { key: 'payments', title: 'Payments', component: PaymentsReport },
  { key: 'tables', title: 'Tables', component: TablesReport }
] as const

const REPORT_KEYS = REPORTS.map(report => report.key)

/**
 * Reports index: one date range picker and one tab per report. The open
 * report lives in the URL as `?report=`, next to the range, so a link to a
 * report for a month can be shared or bookmarked.
 */
export function ReportsPage() {
  const { timezone } = useRestaurantContext()
  const [report, setReport] = useQueryState(
    'report',
    parseAsStringLiteral(REPORT_KEYS).withDefault('sales')
  )

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PageHeading
          title="Reports"
          description="Sales, items, taxes, payments, and tables for any date range."
          icon={BarChart3}
        />
        <DateRangePicker timeZone={timezone} />
      </div>

      <Tabs
        value={report}
        onValueChange={value => {
          if (REPORT_KEYS.includes(value as (typeof REPORT_KEYS)[number])) {
            void setReport(value as (typeof REPORT_KEYS)[number])
          }
        }}
        className="gap-6"
      >
        <TabsList className="w-full justify-start overflow-x-auto sm:w-auto">
          {REPORTS.map(item => (
            <TabsTrigger key={item.key} value={item.key}>
              {item.title}
            </TabsTrigger>
          ))}
        </TabsList>

        {REPORTS.map(item => (
          <TabsContent key={item.key} value={item.key}>
            {report === item.key ? <item.component /> : null}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
