/**
 * Build an RFC-4180-safe UTF-8 CSV document.
 *
 * Quotes fields that contain commas, quotes, or newlines, doubles embedded
 * quotes, and prefixes the output with a UTF-8 BOM so Excel opens UTF-8
 * values (₹, GSTIN text) correctly instead of mojibake.
 *
 * Pure and dependency-free so both the server (action) and client (download)
 * can use it.
 */
export function toCsv(
  headers: string[],
  rows: (string | number | null)[][]
): string {
  const escape = (value: string): string => {
    if (/[",\n\r]/.test(value)) {
      return `"${value.replace(/"/g, '""')}"`
    }
    return value
  }

  const line = (cells: (string | number | null)[]) =>
    cells
      .map(cell =>
        escape(cell === null || cell === undefined ? '' : String(cell))
      )
      .join(',')

  return '\uFEFF' + line(headers) + '\n' + rows.map(line).join('\n') + '\n'
}
