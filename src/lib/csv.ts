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
 * accented names correctly. Pure and dependency-free beyond the parser, so the
 * browser can build downloads from data it already holds.
 */
export function toCsv<T extends object>(
  columns: CsvColumn<T>[],
  rows: T[]
): string {
  return new Parser<T, T>({
    fields: columns,
    withBOM: true,
    eol: '\n'
  }).parse(rows)
}
