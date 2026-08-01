import { describe, expect, test } from 'bun:test'
import { type AddOnGroup, resolveAddOnSelection } from '~/lib/add-ons'

function group(
  partial: Partial<AddOnGroup> & {
    id: string
    name: string
    addOns: AddOnGroup['addOns']
  }
): AddOnGroup {
  return {
    isRequired: false,
    minSelections: 0,
    maxSelections: null,
    ...partial
  }
}

const sizeGroup = group({
  id: 'grp_size',
  name: 'Size',
  isRequired: true,
  minSelections: 1,
  maxSelections: 1,
  addOns: [
    { id: 'opt_s', name: 'Small', price: '0', isAvailable: true },
    { id: 'opt_l', name: 'Large', price: '30', isAvailable: true },
    { id: 'opt_xl', name: 'XL', price: '50', isAvailable: false }
  ]
})

const toppingsGroup = group({
  id: 'grp_top',
  name: 'Toppings',
  isRequired: false,
  minSelections: 0,
  maxSelections: 2,
  addOns: [
    { id: 'opt_cheese', name: 'Cheese', price: '20', isAvailable: true },
    { id: 'opt_olive', name: 'Olives', price: '15', isAvailable: true },
    { id: 'opt_ham', name: 'Ham', price: '25', isAvailable: true }
  ]
})

describe('resolveAddOnSelection', () => {
  test('accepts a valid required selection and totals prices', () => {
    const result = resolveAddOnSelection(
      [sizeGroup, toppingsGroup],
      ['opt_l', 'opt_cheese']
    )
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.addOns).toHaveLength(2)
    expect(result.addOnPriceTotal.toNumber()).toBe(50)
    expect(result.addOns.map(a => a.addOnId).sort()).toEqual([
      'opt_cheese',
      'opt_l'
    ])
    expect(result.addOns.find(a => a.addOnId === 'opt_l')?.groupId).toBe(
      'grp_size'
    )
  })

  test('rejects when a required group has no selection', () => {
    const result = resolveAddOnSelection([sizeGroup, toppingsGroup], [])
    expect(result.valid).toBe(false)
    if (result.valid) return
    expect(result.reason.toLowerCase()).toContain('size')
  })

  test('rejects below minSelections', () => {
    const multi = group({
      id: 'grp_sauces',
      name: 'Sauces',
      isRequired: true,
      minSelections: 2,
      maxSelections: 3,
      addOns: [
        { id: 's1', name: 'A', price: '5', isAvailable: true },
        { id: 's2', name: 'B', price: '5', isAvailable: true },
        { id: 's3', name: 'C', price: '5', isAvailable: true }
      ]
    })
    const result = resolveAddOnSelection([multi], ['s1'])
    expect(result.valid).toBe(false)
    if (result.valid) return
    expect(result.reason.toLowerCase()).toContain('at least 2')
  })

  test('rejects above maxSelections', () => {
    const result = resolveAddOnSelection(
      [sizeGroup, toppingsGroup],
      ['opt_s', 'opt_cheese', 'opt_olive', 'opt_ham']
    )
    expect(result.valid).toBe(false)
    if (result.valid) return
    expect(result.reason.toLowerCase()).toContain('up to 2')
  })

  test('rejects unavailable add-ons', () => {
    const result = resolveAddOnSelection([sizeGroup], ['opt_xl'])
    expect(result.valid).toBe(false)
    if (result.valid) return
    expect(result.reason.toLowerCase()).toContain('unavailable')
  })

  test('rejects unknown add-on ids (foreign or forged)', () => {
    const result = resolveAddOnSelection([sizeGroup], ['opt_forged'])
    expect(result.valid).toBe(false)
    if (result.valid) return
    expect(result.reason.toLowerCase()).toContain('unavailable')
  })

  test('dedupes selected ids so one option counts once', () => {
    const result = resolveAddOnSelection(
      [sizeGroup, toppingsGroup],
      ['opt_l', 'opt_l', 'opt_cheese', 'opt_cheese']
    )
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.addOns).toHaveLength(2)
    expect(result.addOnPriceTotal.toNumber()).toBe(50)
  })

  test('optional groups may be omitted entirely', () => {
    const result = resolveAddOnSelection([sizeGroup, toppingsGroup], ['opt_s'])
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.addOns).toHaveLength(1)
    expect(result.addOnPriceTotal.toNumber()).toBe(0)
  })

  test('item with no groups accepts an empty selection', () => {
    const result = resolveAddOnSelection([], [])
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.addOns).toEqual([])
    expect(result.addOnPriceTotal.toNumber()).toBe(0)
  })

  test('item with no groups rejects any selected id', () => {
    const result = resolveAddOnSelection([], ['opt_ghost'])
    expect(result.valid).toBe(false)
  })
})
