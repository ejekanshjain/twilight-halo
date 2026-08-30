import { describe, expect, test } from 'bun:test'
import { toCsv } from '~/lib/csv'

describe('toCsv', () => {
  test('starts with a UTF-8 BOM so Excel reads ₹ and GSTIN correctly', () => {
    const csv = toCsv(['A'], [[1]])
    expect(csv.startsWith('\uFEFF')).toBe(true)
  })

  test('escapes quotes, commas, and newlines inside fields', () => {
    const csv = toCsv(
      ['Name', 'Note'],
      [
        ['Doe, Jane', 'said "hi"'],
        ['Line', 'one\ntwo']
      ]
    )
    // Assert the whole document: line-splitting would break on the embedded
    // newline inside the quoted field.
    expect(csv).toBe(
      '\uFEFF' +
        'Name,Note\n' +
        '"Doe, Jane","said ""hi"""\n' +
        'Line,"one\ntwo"\n'
    )
  })

  test('leaves simple fields unquoted and nulls empty', () => {
    const csv = toCsv(
      ['A', 'B'],
      [
        ['x', 1],
        [null, null]
      ]
    )
    const lines = csv.replace('\uFEFF', '').trim().split('\n')
    expect(lines[0]).toBe('A,B')
    expect(lines[1]).toBe('x,1')
    expect(lines[2]).toBe(',')
  })

  test('terminates the document with a newline', () => {
    const csv = toCsv(['A'], [['x']])
    expect(csv.endsWith('\n')).toBe(true)
  })
})
