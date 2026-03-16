/**
 * Formats a date to a localized 'en-US' string.
 *
 * @param date - The date to format (Date, string, number, or null/undefined). Returns '—' for null/undefined.
 * @param options.short - Use abbreviated month (e.g. "Jan") instead of full month name (default: false)
 * @param options.time - Include hour and minute (default: false)
 * @param options.noYear - Exclude the year (default: false)
 */
export const formatDate = (
  date: Date | string | number | null | undefined,
  options?: { short?: boolean; time?: boolean; noYear?: boolean }
): string => {
  if (date == null) return '—'
  return new Date(date).toLocaleDateString('en-US', {
    ...(options?.noYear ? {} : { year: 'numeric' }),
    month: options?.short ? 'short' : 'long',
    day: 'numeric',
    ...(options?.time ? { hour: '2-digit', minute: '2-digit' } : {})
  })
}
