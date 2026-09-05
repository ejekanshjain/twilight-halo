import { z } from 'zod'
import { stringValidation, withDashboardDateRange } from '~/lib/validations'

/** Every report takes one restaurant and a half-open `[from, to)` range. */
export const reportRangeSchema = withDashboardDateRange(
  z.object({
    restaurantId: stringValidation,
    from: z.coerce.date(),
    to: z.coerce.date()
  })
)

export type ReportRangeInput = z.infer<typeof reportRangeSchema>
