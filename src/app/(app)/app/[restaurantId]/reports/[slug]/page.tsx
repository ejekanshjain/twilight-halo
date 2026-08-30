import { notFound } from 'next/navigation'
import { reportMetaBySlug } from '~/lib/reports/registry'
import { ReportPage } from '~/lib/reports/report-page'

export default async function ReportSlugPage({
  params
}: {
  params: Promise<{ restaurantId: string; slug: string }>
}) {
  const { slug } = await params
  const report = reportMetaBySlug.get(slug)
  if (!report) notFound()
  return <ReportPage report={report} />
}

/** Prerender the known report slugs. */
export function generateStaticParams() {
  return [...reportMetaBySlug.keys()].map(slug => ({ slug }))
}
