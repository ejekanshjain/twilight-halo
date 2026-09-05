import { describe, expect, test } from 'bun:test'
import { toCsv, type CsvColumn } from '~/lib/csv'

type Row = { name: string; note: string | null; amount: number }

const columns: CsvColumn<Row>[] = [
  { label: 'Name', value: row => row.name },
  { label: 'Note', value: row => row.note },
  { label: 'Amount', value: row => row.amount.toFixed(2) }
]

describe('toCsv', () => {
  test('starts with a UTF-8 BOM so Excel reads ₹ and accented names correctly', () => {
    const csv = toCsv(columns, [{ name: 'Chai', note: null, amount: 1 }])
    expect(csv.startsWith('﻿')).toBe(true)
  })

  test('writes column labels as the header and escapes quotes, commas, and newlines', () => {
    const csv = toCsv(columns, [
      { name: 'Doe, Jane', note: 'said "hi"', amount: 10.5 },
      { name: 'Line', note: 'one\ntwo', amount: 0 }
    ])
    // Assert the whole document: line-splitting would break on the embedded
    // newline inside the quoted field.
    expect(csv).toBe(
      '﻿' +
        '"=""Name""","=""Note""","=""Amount"""\n' +
        '"=""Doe, Jane""","=""said """"hi""""""","=""10.50"""\n' +
        '"=""Line""","=""one\ntwo""","=""0.00"""'
    )
  })

  test('writes null cells as empty', () => {
    const csv = toCsv(columns, [{ name: 'Water', note: null, amount: 0 }])
    const lines = csv.replace('﻿', '').split('\n')
    expect(lines[1]).toBe('"=""Water""",,"=""0.00"""')
  })

  test('writes only the header when there are no rows', () => {
    const csv = toCsv(columns, [])
    expect(csv.replace('﻿', '')).toBe('"=""Name""","=""Note""","=""Amount"""')
  })

  test('writes formula-looking strings as Excel text so they stay inert', () => {
    const csv = toCsv(columns, [
      {
        name: '=HYPERLINK("http://evil.example","x")',
        note: '+1+1',
        amount: 0
      }
    ])
    expect(csv).toBe(
      '﻿' +
        '"=""Name""","=""Note""","=""Amount"""\n' +
        '"=""=HYPERLINK(""""http://evil.example"""",""""x"""")""","=""+1+1""","=""0.00"""'
    )
  })
})
