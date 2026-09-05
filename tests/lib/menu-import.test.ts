import { describe, expect, test } from 'bun:test'
import { AppError } from '~/lib/errors'
import { normalizeImportedPrices } from '~/lib/menu-import'

describe('normalizeImportedPrices', () => {
  const items = [
    { name: 'Chai', price: 12.499 },
    { name: 'Water', price: 0.005 },
    { name: 'Thali', price: 250 }
  ]

  test('rounds each model price once to the currency scale', () => {
    expect(normalizeImportedPrices(items, 'USD').map(i => i.price)).toEqual([
      '12.50',
      '0.01',
      '250.00'
    ])
    expect(normalizeImportedPrices(items, 'KWD').map(i => i.price)).toEqual([
      '12.499',
      '0.005',
      '250.000'
    ])
    expect(normalizeImportedPrices(items, 'JPY').map(i => i.price)).toEqual([
      '12',
      '0',
      '250'
    ])
  })

  test('keeps the other fields and rejects unusable prices by name', () => {
    const [chai] = normalizeImportedPrices(items, 'USD')
    expect(chai).toMatchObject({ name: 'Chai', price: '12.50' })
    expect(() =>
      normalizeImportedPrices([{ name: 'Broken', price: -1 }], 'USD')
    ).toThrow(AppError)
    expect(() =>
      normalizeImportedPrices([{ name: 'Broken', price: Number.NaN }], 'USD')
    ).toThrow('Broken')
  })
})
