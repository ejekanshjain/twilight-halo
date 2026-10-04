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
    { id: 'opt_jalapeno', name: 'Jalapeños', price: '25', isAvailable: true }
  ]
})

/** Two-digit currency unless a case says otherwise. */
const resolve = (groups: AddOnGroup[], ids: string[], digits = 2) =>
  resolveAddOnSelection(groups, ids, digits)

describe('resolveAddOnSelection', () => {
  test('accepts a valid required selection and totals prices', () => {
    const result = resolve([sizeGroup, toppingsGroup], ['opt_l', 'opt_cheese'])
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.addOns).toHaveLength(2)
    expect(result.addOnPriceTotal).toBe('50')
    expect(result.addOns.map(a => a.addOnId).sort()).toEqual([
      'opt_cheese',
      'opt_l'
    ])
    expect(result.addOns.find(a => a.addOnId === 'opt_l')?.groupId).toBe(
      'grp_size'
    )
  })

  test('rejects when a required group has no selection', () => {
    const result = resolve([sizeGroup, toppingsGroup], [])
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
    const result = resolve([multi], ['s1'])
    expect(result.valid).toBe(false)
    if (result.valid) return
    expect(result.reason.toLowerCase()).toContain('at least 2')
  })

  test('rejects above maxSelections', () => {
    const result = resolve(
      [sizeGroup, toppingsGroup],
      ['opt_s', 'opt_cheese', 'opt_olive', 'opt_jalapeno']
    )
    expect(result.valid).toBe(false)
    if (result.valid) return
    expect(result.reason.toLowerCase()).toContain('up to 2')
  })

  test('rejects unavailable add-ons', () => {
    const result = resolve([sizeGroup], ['opt_xl'])
    expect(result.valid).toBe(false)
    if (result.valid) return
    expect(result.reason.toLowerCase()).toContain('unavailable')
  })

  test('rejects unknown add-on ids (foreign or forged)', () => {
    const result = resolve([sizeGroup], ['opt_forged'])
    expect(result.valid).toBe(false)
    if (result.valid) return
    expect(result.reason.toLowerCase()).toContain('unavailable')
  })

  test('dedupes selected ids so one option counts once', () => {
    const result = resolve(
      [sizeGroup, toppingsGroup],
      ['opt_l', 'opt_l', 'opt_cheese', 'opt_cheese']
    )
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.addOns).toHaveLength(2)
    expect(result.addOnPriceTotal).toBe('50')
  })

  test('optional groups may be omitted entirely', () => {
    const result = resolve([sizeGroup, toppingsGroup], ['opt_s'])
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.addOns).toHaveLength(1)
    expect(result.addOnPriceTotal).toBe('0')
  })

  test('item with no groups accepts an empty selection', () => {
    const result = resolve([], [])
    expect(result.valid).toBe(true)
    if (!result.valid) return
    expect(result.addOns).toEqual([])
    expect(result.addOnPriceTotal).toBe('0')
  })

  test('item with no groups rejects any selected id', () => {
    const result = resolve([], ['opt_ghost'])
    expect(result.valid).toBe(false)
  })

  test('rejects an add-on priced below the currency scale', () => {
    const extras = group({
      id: 'grp_x',
      name: 'Extras',
      addOns: [{ id: 'x1', name: 'Saffron', price: '0.125', isAvailable: true }]
    })
    const result = resolve([extras], ['x1'])
    expect(result.valid).toBe(false)
    if (result.valid) return
    expect(result.reason).toContain('Saffron')
  })

  test('two sub-scale add-ons that sum to a clean amount are still rejected', () => {
    const extras = group({
      id: 'grp_x',
      name: 'Extras',
      addOns: [
        { id: 'x1', name: 'A', price: '0.125', isAvailable: true },
        { id: 'x2', name: 'B', price: '0.125', isAvailable: true }
      ]
    })
    expect(resolve([extras], ['x1', 'x2']).valid).toBe(false)
    expect(resolve([extras], ['x1', 'x2'], 3).valid).toBe(true)
  })

  test('accepts three decimals for a three-digit currency and none for a zero-digit one', () => {
    const extras = group({
      id: 'grp_x',
      name: 'Extras',
      addOns: [
        { id: 'k1', name: 'K', price: '0.125', isAvailable: true },
        { id: 'j1', name: 'J', price: '50.5', isAvailable: true }
      ]
    })
    const kwd = resolve([extras], ['k1'], 3)
    expect(kwd.valid).toBe(true)
    if (kwd.valid) expect(kwd.addOnPriceTotal).toBe('0.125')
    expect(resolve([extras], ['j1'], 0).valid).toBe(false)
  })
})
