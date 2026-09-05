'use server'

import { loadReportContext } from '~/lib/reports/context'
import { itemsReport } from '~/lib/reports/items'
import { paymentsReport } from '~/lib/reports/payments'
import { salesReport } from '~/lib/reports/sales'
import { tablesReport } from '~/lib/reports/tables'
import { taxesReport } from '~/lib/reports/taxes'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import { reportRangeSchema } from './reports.validation'

/**
 * One action per report. Each resolves the range and the caller's access
 * through `loadReportContext` (owners and admins only), then runs its query.
 * Only the report that is open runs, so switching tabs costs one query set.
 */
export const getSalesReport = authActionClient
  .inputSchema(reportRangeSchema)
  .action(
    withWideEvent('getSalesReport', async ({ parsedInput, ctx }) =>
      salesReport(await loadReportContext(parsedInput, ctx.user.id))
    )
  )

export const getItemsReport = authActionClient
  .inputSchema(reportRangeSchema)
  .action(
    withWideEvent('getItemsReport', async ({ parsedInput, ctx }) =>
      itemsReport(await loadReportContext(parsedInput, ctx.user.id))
    )
  )

export const getTaxesReport = authActionClient
  .inputSchema(reportRangeSchema)
  .action(
    withWideEvent('getTaxesReport', async ({ parsedInput, ctx }) =>
      taxesReport(await loadReportContext(parsedInput, ctx.user.id))
    )
  )

export const getPaymentsReport = authActionClient
  .inputSchema(reportRangeSchema)
  .action(
    withWideEvent('getPaymentsReport', async ({ parsedInput, ctx }) =>
      paymentsReport(await loadReportContext(parsedInput, ctx.user.id))
    )
  )

export const getTablesReport = authActionClient
  .inputSchema(reportRangeSchema)
  .action(
    withWideEvent('getTablesReport', async ({ parsedInput, ctx }) =>
      tablesReport(await loadReportContext(parsedInput, ctx.user.id))
    )
  )
