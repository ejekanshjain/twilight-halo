/**
 * Renders a JSON-LD script tag for search engines.
 * Pass plain serializable objects only; no secrets.
 */
export function JsonLd({
  data
}: {
  data: Record<string, unknown> | Record<string, unknown>[]
}) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  )
}
