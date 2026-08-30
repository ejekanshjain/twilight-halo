'use client'

import { toCsv } from '~/lib/csv'

/**
 * Download `rows` as a UTF-8 CSV file in the browser. Shared by every report,
 * so each report only supplies its headers + rows and the file name.
 */
export function downloadCsv(
  fileName: string,
  headers: string[],
  rows: (string | number | null)[][]
) {
  const csv = toCsv(headers, rows)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}
