/**
 * Report registry. Central index of every restaurant report.
 *
 * This module only carries client-safe report metadata (slug, title,
 * description) so it can be imported from server components and client
 * components alike. The server-only report queries live in `./definitions`
 * and are looked up by slug inside `getReportAction`.
 */

export { reportMetaBySlug, reportMetas, reportSlugs } from './report-meta'
export type { ReportMeta } from './report-meta'
