import { stringExcel } from '@json2csv/formatters'
import { Parser } from '@json2csv/plainjs'

/** One CSV column: the header text and how to read the cell from a row. */
export type CsvColumn<T extends object> = {
  label: string
  value: (row: T) => string | number | null
}

/**
 * Build a UTF-8 CSV document from typed rows with `@json2csv/plainjs`.
 *
 * The output starts with a UTF-8 BOM so Excel reads currency symbols and
 * accented names correctly. String cells use the Excel string formatter so a
 * value like `=HYPERLINK(...)` stays text instead of becoming a formula.
 * The browser can build downloads from data it already holds.
 */
export function toCsv<T extends object>(
  columns: CsvColumn<T>[],
  rows: T[]
): string {
  return new Parser<T, T>({
    fields: columns,
    withBOM: true,
    eol: '\n',
    formatters: {
      string: stringExcel
    }
  }).parse(rows)
}
