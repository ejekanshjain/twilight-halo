'use server'

import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~/db'
import { restaurantsTable } from '~/db/schema'
import {
  buildBucketKeys,
  getGranularity,
  getPreviousRange
} from '~/lib/dashboard-metrics'
import { isManagerRole } from '~/lib/rbac'
import { reportQueryBySlug } from '~/lib/reports/definitions'
import { reportSlugs } from '~/lib/reports/registry'
import { assertMember } from '~/lib/restaurant-access'
import { authActionClient } from '~/lib/safe-action'
import { withDashboardDateRange } from '~/lib/validations'

/**
 * Generic report action.
 *
 * Resolves the report query by slug, validates the restaurant + date range,
 * and delegates to the report's own query. Every report page calls this one
 * action; the report supplies its query in `definitions` and its client-safe
 * metadata in `report-meta`.
 */
export const getReportAction = authActionClient
  .inputSchema(
    withDashboardDateRange(
      z.object({
        slug: z.enum(reportSlugs as [string, ...string[]]),
        restaurantId: z.string(),
        from: z.coerce.date(),
        to: z.coerce.date()
      })
    )
  )
  .action(async ({ parsedInput: { slug, restaurantId, from, to }, ctx }) => {
    const query = reportQueryBySlug[slug]
    if (!query) throw new Error('Unknown report')

    const membership = await assertMember(restaurantId, ctx.user.id)
    const canSeeFinancials = isManagerRole(membership.role)

    // All boundaries are the restaurant's local days so generated bucket keys
    // and SQL bucket labels stay in lock-step (see dashboard.ts).
    const restaurant = await db.query.restaurantsTable.findFirst({
      where: eq(restaurantsTable.id, restaurantId),
      columns: { timezone: true, currencyCode: true }
    })
    const timeZone = restaurant?.timezone ?? 'UTC'
    const currencyCode = restaurant?.currencyCode ?? 'INR'

    const granularity = getGranularity(from, to, timeZone)
    const keys = buildBucketKeys(from, to, granularity, timeZone)
    const prev = getPreviousRange(from, to)

    const data = await query({
      restaurantId,
      from,
      to,
      timeZone,
      currencyCode,
      granularity,
      keys,
      prev
    })

    // A report that yields no financial data for staff is returned zeroed/empty
    // rather than thrown, mirroring the dashboard's soft gating.
    if (!canSeeFinancials) {
      return {
        canSeeFinancials,
        kpis: [],
        charts: [],
        tables: [],
        csv: { headers: [], rows: [], description: '' }
      }
    }

    return data
  })
