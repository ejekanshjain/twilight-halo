import { isDateKey } from '~/lib/timezone'

export function formatNumber(value: number): string {
  return new Intl.NumberFormat().format(value)
}

/**
 * Short axis/tooltip label for a `YYYY-MM-DD` bucket key.
 *
 * Keys are pure calendar days from the restaurant zone, not instants. Format
 * them in UTC so the viewer's process TZ cannot shift "Mar 1" to "Feb 28".
 */
export function formatDateLabel(date: string): string {
  if (!isDateKey(date)) return date

  const [year = 1970, month = 1, day = 1] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC'
  }).format(new Date(Date.UTC(year, month - 1, day)))
}
