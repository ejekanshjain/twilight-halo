import { describe, expect, test } from 'bun:test'
import Decimal from 'decimal.js'
import {
  calculate,
  type CalcDiscount,
  type CalcItem,
  type CalcOptions,
  type CalcTaxRate
} from '~/lib/calculation'
import { AppError } from '~/lib/errors'

const usd: CalcOptions = {
  currencyCode: 'USD',
  taxRounding: 'line',
  roundingMode: 'half_up'
}
const inr: CalcOptions = { ...usd, currencyCode: 'INR' }
const kwd: CalcOptions = { ...usd, currencyCode: 'KWD' }
const jpy: CalcOptions = { ...usd, currencyCode: 'JPY' }

const rate = (
  name: string,
  value: string,
  extra: Partial<CalcTaxRate> = {}
): CalcTaxRate => ({
  sortOrder: 0,
  name,
  rate: value,
  exemptionType: 'none',
  exemptionValue: '0',
  ...extra
})

const line = (
  price: string,
  quantity: number,
  taxRates: CalcTaxRate[] = [],
  extra: Partial<CalcItem> = {}
): CalcItem => ({
  id: `${price}x${quantity}`,
  price,
  quantity,
  discounts: [],
  taxCalculationType: 'exclusive',
  taxRates,
  ...extra
})

const inclusive = (
  price: string,
  quantity: number,
  taxRates: CalcTaxRate[],
  extra: Partial<CalcItem> = {}
) =>
  line(price, quantity, taxRates, { taxCalculationType: 'inclusive', ...extra })

const discount = (
  name: string,
  type: CalcDiscount['type'],
  value: string,
  apply: CalcDiscount['apply'],
  sortOrder = 0
): CalcDiscount => ({ sortOrder, name, type, value, apply })

const gst = () => [rate('CGST', '2.5'), rate('SGST', '2.5', { sortOrder: 1 })]

describe('exclusive tax, line policy, USD', () => {
  test('9.99 at 8.25%', () => {
    const r = calculate([line('9.99', 1, [rate('Sales', '8.25')])], usd)
    const [item] = r.itemsWithTotal
    expect(item!.subtotal).toBe('9.99')
    expect(item!.totalTax).toBe('0.82')
    expect(item!.total).toBe('10.81')
    expect(item!.taxComponents).toMatchObject([
      { name: 'Sales', rate: '8.25', taxable: '9.99', amount: '0.82' }
    ])
    expect(r.overall.total).toBe('10.81')
    expect(r.overall.item.totalTax).toBe('0.82')
  })

  test('9.99 x 3 rounds the line tax, not the unit tax times three', () => {
    const r = calculate([line('9.99', 3, [rate('Sales', '8.25')])], usd)
    expect(r.overall.item.subtotal).toBe('29.97')
    expect(r.overall.item.totalTax).toBe('2.47')
    expect(r.overall.total).toBe('32.44')
  })

  test('components round separately and the line tax is their sum', () => {
    const r = calculate([line('10.10', 1, gst())], usd)
    expect(r.itemsWithTotal[0]!.taxComponents.map(c => c.amount)).toEqual([
      '0.25',
      '0.25'
    ])
    expect(r.itemsWithTotal[0]!.totalTax).toBe('0.50')
    expect(r.overall.total).toBe('10.60')
    expect(r.overall.taxBreakdown).toEqual([
      { name: 'CGST', rate: '2.5', taxable: '10.10', amount: '0.25' },
      { name: 'SGST', rate: '2.5', taxable: '10.10', amount: '0.25' }
    ])
  })

  test('tiny line, zero rate, untaxed line, and a 100% rate', () => {
    expect(
      calculate([line('0.01', 1, [rate('VAT', '18')])], usd).overall
    ).toMatchObject({ item: { totalTax: '0.00' }, total: '0.01' })

    const zero = calculate([line('10.00', 1, [rate('Exempt', '0')])], usd)
    expect(zero.overall.item.totalTax).toBe('0.00')
    expect(zero.overall.taxBreakdown).toEqual([
      { name: 'Exempt', rate: '0', taxable: '10.00', amount: '0.00' }
    ])

    const untaxed = calculate([line('10.00', 2)], usd)
    expect(untaxed.overall.item.totalTax).toBe('0.00')
    expect(untaxed.overall.taxBreakdown).toEqual([])
    expect(untaxed.overall.total).toBe('20.00')

    const full = calculate([line('12.34', 1, [rate('Luxury', '100')])], usd)
    expect(full.overall.item.totalTax).toBe('12.34')
    expect(full.overall.total).toBe('24.68')
  })

  test('a price below the currency scale is rejected', () => {
    expect(() => calculate([line('0.125', 1)], usd)).toThrow(AppError)
    const r = calculate(
      [line('0.13', 1), line('0.13', 1), line('0.13', 1)],
      usd
    )
    expect(r.overall.total).toBe('0.39')
  })

  test('same tax name with different rates stays separate; sortOrder does not change math', () => {
    const r = calculate(
      [
        line('10.00', 1, [rate('VAT', '5')]),
        line('10.00', 1, [rate('VAT', '20')])
      ],
      usd
    )
    expect(
      r.overall.taxBreakdown.map(t => `${t.name}@${t.rate}=${t.amount}`)
    ).toEqual(['VAT@5=0.50', 'VAT@20=2.00'])

    const sorted = calculate([line('10.10', 1, gst())], usd)
    const reversed = calculate(
      [
        line('10.10', 1, [
          rate('SGST', '2.5', { sortOrder: 1 }),
          rate('CGST', '2.5')
        ])
      ],
      usd
    )
    expect(reversed.overall).toEqual(sorted.overall)
  })
})

describe('inclusive tax, line policy, INR', () => {
  test('100 at 18% splits exactly', () => {
    const r = calculate([inclusive('100', 1, [rate('GST', '18')])], inr)
    expect(r.overall.item.totalTax).toBe('15.25')
    expect(r.overall.item.subtotal).toBe('84.75')
    expect(r.overall.total).toBe('100.00')
  })

  test('equal rates stay equal and the sticker price holds', () => {
    const r = calculate([inclusive('10', 3, gst())], inr)
    expect(r.itemsWithTotal[0]!.taxComponents.map(c => c.amount)).toEqual([
      '0.71',
      '0.71'
    ])
    expect(r.overall.item.totalTax).toBe('1.42')
    expect(r.overall.item.subtotal).toBe('28.58')
    expect(r.overall.total).toBe('30.00')

    const small = calculate([inclusive('10.10', 1, gst())], inr)
    expect(small.itemsWithTotal[0]!.taxComponents.map(c => c.amount)).toEqual([
      '0.24',
      '0.24'
    ])
    expect(small.overall.item.totalTax).toBe('0.48')
    expect(small.overall.item.subtotal).toBe('9.62')
  })

  test('small inclusive amounts', () => {
    expect(
      calculate([inclusive('1', 1, [rate('GST', '18')])], inr).overall.item
    ).toMatchObject({ totalTax: '0.15', subtotal: '0.85' })
    expect(
      calculate([inclusive('0.05', 1, [rate('GST', '18')])], inr).overall.item
    ).toMatchObject({ totalTax: '0.01', subtotal: '0.04' })
    expect(
      calculate([inclusive('10', 1, [rate('Zero', '0')])], inr).overall
    ).toMatchObject({
      item: { totalTax: '0.00', subtotal: '10.00' },
      total: '10.00'
    })
  })

  test('before-tax discounts and exemptions are rejected in inclusive mode', () => {
    expect(() =>
      calculate(
        [
          inclusive('100', 1, [rate('GST', '18')], {
            discounts: [discount('Promo', 'percentage', '10', 'before_tax')]
          })
        ],
        inr
      )
    ).toThrow(AppError)
    expect(() =>
      calculate(
        [
          inclusive('100', 1, [
            rate('GST', '18', {
              exemptionType: 'percentage',
              exemptionValue: '50'
            })
          ])
        ],
        inr
      )
    ).toThrow(AppError)
  })
})

describe('three-decimal and zero-decimal currencies', () => {
  test('KWD keeps three decimals everywhere', () => {
    const r = calculate([line('1.250', 1, [rate('VAT', '5')])], kwd)
    expect(r.overall.item.totalTax).toBe('0.063')
    expect(r.overall.total).toBe('1.313')

    const tiny = calculate([line('0.001', 7, [rate('VAT', '15')])], kwd)
    expect(tiny.overall.item.subtotal).toBe('0.007')
    expect(tiny.overall.item.totalTax).toBe('0.001')
    expect(tiny.overall.total).toBe('0.008')

    const incl = calculate([inclusive('1.000', 1, [rate('VAT', '5')])], kwd)
    expect(incl.overall.item.totalTax).toBe('0.048')
    expect(incl.overall.item.subtotal).toBe('0.952')

    for (const value of [
      r.overall.total,
      r.overall.item.subtotal,
      incl.overall.item.totalTax
    ]) {
      expect(value).toMatch(/^\d+\.\d{3}$/)
    }
  })

  test('JPY has no decimals and rejects fractional prices', () => {
    expect(
      calculate([line('1234', 1, [rate('Tax', '10')])], jpy).overall
    ).toMatchObject({ item: { totalTax: '123' }, total: '1357' })
    expect(
      calculate([line('1235', 1, [rate('Tax', '10')])], jpy).overall
    ).toMatchObject({ item: { totalTax: '124' }, total: '1359' })
    expect(
      calculate([inclusive('1000', 1, [rate('Tax', '10')])], jpy).overall.item
    ).toMatchObject({ totalTax: '91', subtotal: '909' })
    expect(() => calculate([line('100.5', 1)], jpy)).toThrow(AppError)
    expect(
      calculate([line('1234', 1, [rate('Tax', '10')])], jpy).overall.total
    ).not.toContain('.')
  })
})

describe('discounts', () => {
  test('before-tax percentage reduces the taxable base', () => {
    const r = calculate(
      [
        line('100', 1, [rate('VAT', '18')], {
          discounts: [discount('Promo', 'percentage', '10', 'before_tax')]
        })
      ],
      usd
    )
    expect(r.overall.item.subtotal).toBe('90.00')
    expect(r.overall.item.totalTax).toBe('16.20')
    expect(r.overall.item.totalDiscount).toBe('10.00')
    expect(r.overall.total).toBe('106.20')
    expect(r.overall.discountBreakdown).toEqual([
      { name: 'Promo', amount: '10.00' }
    ])
  })

  test('after-tax flat discount leaves tax alone', () => {
    const r = calculate(
      [
        line('100', 1, [rate('VAT', '18')], {
          discounts: [discount('Voucher', 'flat', '5', 'after_tax')]
        })
      ],
      usd
    )
    expect(r.overall.item.totalTax).toBe('18.00')
    expect(r.overall.total).toBe('113.00')
  })

  test('stacked percentage discounts apply on the running base', () => {
    const r = calculate(
      [
        line('100', 1, [], {
          discounts: [
            discount('First', 'percentage', '10', 'before_tax', 0),
            discount('Second', 'percentage', '10', 'before_tax', 1)
          ]
        })
      ],
      usd
    )
    expect(r.overall.item.totalDiscount).toBe('19.00')
    expect(r.overall.discountBreakdown).toEqual([
      { name: 'First', amount: '10.00' },
      { name: 'Second', amount: '9.00' }
    ])
  })

  test('discounts never push a line negative and tiny percentages round to zero', () => {
    const r = calculate(
      [
        line('10', 1, [rate('VAT', '18')], {
          discounts: [discount('Big', 'flat', '500', 'before_tax')]
        })
      ],
      usd
    )
    expect(r.overall.item.totalDiscount).toBe('10.00')
    expect(r.overall.total).toBe('0.00')
    expect(r.overall.item.totalTax).toBe('0.00')

    const tiny = calculate(
      [
        line('0.01', 1, [], {
          discounts: [discount('Tiny', 'percentage', '33.333', 'before_tax')]
        })
      ],
      usd
    )
    expect(tiny.overall.item.totalDiscount).toBe('0.00')
  })

  test('inclusive after-tax discount reduces the sticker price and the tax inside it', () => {
    const r = calculate(
      [
        inclusive('100', 1, [rate('GST', '18')], {
          discounts: [discount('Promo', 'percentage', '10', 'after_tax')]
        })
      ],
      inr
    )
    expect(r.overall.total).toBe('90.00')
    expect(r.overall.item.totalTax).toBe('13.73')
    expect(r.overall.item.subtotal).toBe('76.27')
  })

  test('discount rounding follows the mode', () => {
    const item = () =>
      line('0.10', 1, [], {
        discounts: [discount('Odd', 'percentage', '33.333', 'before_tax')]
      })
    expect(calculate([item()], usd).overall.item.totalDiscount).toBe('0.03')
    expect(
      calculate([item()], { ...usd, roundingMode: 'down' }).overall.item
        .totalDiscount
    ).toBe('0.03')
    expect(
      calculate([item()], { ...usd, roundingMode: 'up' }).overall.item
        .totalDiscount
    ).toBe('0.04')
  })
})

describe('exemptions', () => {
  test('percentage exemption', () => {
    const r = calculate(
      [
        line('100', 1, [
          rate('VAT', '18', {
            exemptionType: 'percentage',
            exemptionValue: '50'
          })
        ])
      ],
      usd
    )
    expect(r.itemsWithTotal[0]!.taxComponents[0]).toMatchObject({
      name: 'VAT',
      rate: '18',
      taxable: '50.00',
      amount: '9.00'
    })
    expect(r.overall.total).toBe('109.00')
  })

  test('per-unit amount exemption and an exemption larger than the line', () => {
    const r = calculate(
      [
        line('100', 3, [
          rate('VAT', '18', { exemptionType: 'amount', exemptionValue: '10' })
        ])
      ],
      usd
    )
    expect(r.itemsWithTotal[0]!.taxComponents[0]).toMatchObject({
      taxable: '270.00',
      amount: '48.60'
    })

    const capped = calculate(
      [
        line('5', 1, [
          rate('VAT', '18', { exemptionType: 'amount', exemptionValue: '10' })
        ])
      ],
      usd
    )
    expect(capped.overall.item.totalTax).toBe('0.00')
  })
})

describe('tax components', () => {
  test('carry only the rate fields, not extra properties from the input rows', () => {
    // Actions pass database rows as rates. Echoing them back would carry the
    // old row id into the re-insert on order edit.
    const dbRow = {
      ...rate('Sales', '8.25'),
      id: 'sales_order_item_tax_rate_old',
      salesOrderItemId: 'item_old',
      createdAt: new Date(0),
      updatedAt: new Date(0)
    }
    const r = calculate([line('9.99', 1, [dbRow])], usd)
    expect(r.itemsWithTotal[0]!.taxComponents).toEqual([
      {
        sortOrder: 0,
        name: 'Sales',
        rate: '8.25',
        exemptionType: 'none',
        exemptionValue: '0',
        taxable: '9.99',
        amount: '0.82'
      }
    ])
  })
})

describe('invoice policy: one rounding per rate per document', () => {
  const invoiceUsd: CalcOptions = { ...usd, taxRounding: 'invoice' }
  const threeLines = () => [
    line('9.99', 1, [rate('Sales', '8.25')]),
    line('9.99', 1, [rate('Sales', '8.25')]),
    line('9.99', 1, [rate('Sales', '8.25')])
  ]

  test('line policy sums three rounded lines, invoice policy rounds the exact sum', () => {
    const perLine = calculate(threeLines(), usd)
    expect(perLine.overall.item.totalTax).toBe('2.46')
    expect(perLine.overall.total).toBe('32.43')

    const perInvoice = calculate(threeLines(), invoiceUsd)
    expect(perInvoice.overall.item.totalTax).toBe('2.47')
    expect(perInvoice.overall.total).toBe('32.44')
    expect(perInvoice.overall.taxBreakdown).toEqual([
      { name: 'Sales', rate: '8.25', taxable: '29.97', amount: '2.47' }
    ])
    // Lines still read sensibly on their own.
    expect(perInvoice.itemsWithTotal.map(i => i.total)).toEqual([
      '10.81',
      '10.81',
      '10.81'
    ])
    expect(perInvoice.taxRounding).toBe('invoice')
  })

  test('Japan: two lines of 1234 at 10% under each mode', () => {
    const lines = () => [
      line('1234', 1, [rate('Tax', '10')]),
      line('1234', 1, [rate('Tax', '10')])
    ]
    const down = { ...jpy, roundingMode: 'down' as const }
    expect(calculate(lines(), down).overall.item.totalTax).toBe('246')
    expect(
      calculate(lines(), { ...down, taxRounding: 'invoice' }).overall.item
        .totalTax
    ).toBe('246')
    expect(calculate(lines(), jpy).overall.item.totalTax).toBe('246')
    const invoiceHalfUp = calculate(lines(), { ...jpy, taxRounding: 'invoice' })
    expect(invoiceHalfUp.overall.item.totalTax).toBe('247')
    expect(invoiceHalfUp.overall.total).toBe('2715')
  })

  test('inclusive lines keep their sticker total and split tax once per rate', () => {
    const r = calculate(
      [inclusive('10', 3, gst()), inclusive('10.10', 1, gst())],
      { ...inr, taxRounding: 'invoice' }
    )
    expect(r.overall.total).toBe('40.10')
    expect(r.overall.taxBreakdown.map(t => t.amount)).toEqual(['0.95', '0.95'])
    expect(r.overall.item.totalTax).toBe('1.90')
    expect(r.overall.item.subtotal).toBe('38.20')
    expect(r.overall.taxBreakdown.map(t => t.taxable)).toEqual([
      '38.20',
      '38.20'
    ])
  })

  test('inclusive taxable bases reconcile with the header, not with the line nets', () => {
    // Two GBP lines of 10.00 at 20% inclusive: each line nets 8.33 on its own
    // (tax 1.67), but the header rounds 3.3333 once to 3.33 and nets 16.67.
    const gb = calculate(
      [
        inclusive('10.00', 1, [rate('VAT', '20')], { id: 'a' }),
        inclusive('10.00', 1, [rate('VAT', '20')], { id: 'b' })
      ],
      { currencyCode: 'GBP', taxRounding: 'invoice', roundingMode: 'half_up' }
    )
    expect(gb.overall.item.subtotal).toBe('16.67')
    expect(gb.overall.taxBreakdown).toEqual([
      { name: 'VAT', rate: '20', taxable: '16.67', amount: '3.33' }
    ])
    expect(gb.itemsWithTotal.map(i => i.subtotal)).toEqual(['8.33', '8.33'])

    // Japan, rounded down: line nets 910 + 910 would print 1820 on a 2000
    // bill with 181 tax. The header net is 1819.
    const jp = calculate(
      [
        inclusive('1000', 1, [rate('Consumption', '10')], { id: 'a' }),
        inclusive('1000', 1, [rate('Consumption', '10')], { id: 'b' })
      ],
      { currencyCode: 'JPY', taxRounding: 'invoice', roundingMode: 'down' }
    )
    expect(jp.overall.total).toBe('2000')
    expect(jp.overall.item.subtotal).toBe('1819')
    expect(jp.overall.taxBreakdown).toEqual([
      { name: 'Consumption', rate: '10', taxable: '1819', amount: '181' }
    ])

    // Under `line` the line nets are the header, so nothing moves.
    const gbLine = calculate(
      [
        inclusive('10.00', 1, [rate('VAT', '20')], { id: 'a' }),
        inclusive('10.00', 1, [rate('VAT', '20')], { id: 'b' })
      ],
      { currencyCode: 'GBP', taxRounding: 'line', roundingMode: 'half_up' }
    )
    expect(gbLine.overall.item.subtotal).toBe('16.66')
    expect(gbLine.overall.taxBreakdown[0]!.taxable).toBe('16.66')
  })

  test('taxable per rate is the exact sum and the amount is a single rounding of the exact raw sum', () => {
    const items = [
      line('3.33', 1, [rate('VAT', '20')]),
      line('4.44', 2, [rate('VAT', '20')]),
      line('5.55', 3, [rate('VAT', '20')])
    ]
    const r = calculate(items, invoiceUsd)
    const taxable = new Decimal('3.33').plus('8.88').plus('16.65')
    const raw = taxable.mul('0.2')
    expect(r.overall.taxBreakdown[0]!.taxable).toBe(taxable.toFixed(2))
    expect(r.overall.taxBreakdown[0]!.amount).toBe(
      raw.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)
    )
    expect(r.overall.item.totalTax).toBe(r.overall.taxBreakdown[0]!.amount)
  })

  test('shared rates merge and different rates stay apart under both policies', () => {
    for (const opts of [usd, invoiceUsd]) {
      const r = calculate(
        [
          line('10.00', 1, [rate('VAT', '20')]),
          line('5.00', 1, [rate('VAT', '20')]),
          line('7.00', 1, [rate('VAT', '5')])
        ],
        opts
      )
      expect(r.overall.taxBreakdown).toEqual([
        { name: 'VAT', rate: '20', taxable: '15.00', amount: '3.00' },
        { name: 'VAT', rate: '5', taxable: '7.00', amount: '0.35' }
      ])
    }
  })

  test('mode never touches sums', () => {
    const items = [
      line('9.99', 1, [rate('Sales', '8.25')]),
      line('0.13', 3, [rate('Sales', '8.25')])
    ]
    const r = calculate(items, { ...usd, roundingMode: 'down' })
    expect(r.overall.item.subtotal).toBe('10.38')
    expect(r.overall.item.totalTax).toBe('0.85')
  })
})

describe('input validation and output shape', () => {
  test('rejects bad quantities, prices, rates, and currencies before any math', () => {
    for (const quantity of [0, -1, 1.5, Number.NaN]) {
      expect(() => calculate([line('1.00', quantity)], usd)).toThrow(AppError)
    }
    for (const price of ['abc', '', '-1']) {
      expect(() => calculate([line(price, 1)], usd)).toThrow(AppError)
    }
    expect(() =>
      calculate([line('1.00', 1, [rate('Neg', '-5')])], usd)
    ).toThrow(AppError)
    expect(() =>
      calculate([line('1.00', 1)], { ...usd, currencyCode: 'XXX' })
    ).toThrow(AppError)
  })

  test('a header total above the money ceiling is rejected', () => {
    expect(() => calculate([line('9999999999.99', 2)], usd)).toThrow(AppError)
  })

  test('no formatted fields, and the currency digits are echoed', () => {
    const r = calculate([line('1.00', 1)], usd)
    const keys = [
      ...Object.keys(r.overall),
      ...Object.keys(r.overall.item),
      ...Object.keys(r.itemsWithTotal[0]!)
    ]
    expect(keys.some(key => key.endsWith('Formatted'))).toBe(false)
    expect(r.digits).toBe(2)
    expect(r.currencyCode).toBe('USD')
  })

  test('recomputing from an output line reproduces the same strings', () => {
    const r = calculate(
      [
        line('9.99', 3, gst(), {
          discounts: [discount('Promo', 'percentage', '10', 'before_tax')]
        })
      ],
      usd
    )
    const again = calculate(
      r.itemsWithTotal.map(i =>
        line(i.price, i.quantity, i.taxRates, {
          discounts: i.discounts,
          taxCalculationType: i.taxCalculationType
        })
      ),
      usd
    )
    expect(again).toEqual(r)
  })
})

/** Deterministic PRNG so a failure prints a reproducible seed. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('invariants over random cases', () => {
  const currencies = [
    ['USD', 2],
    ['KWD', 3],
    ['JPY', 0]
  ] as const
  const rates = ['0', '2.5', '5', '8.25', '12', '18', '28']
  const scaleRe = (digits: number) =>
    digits === 0 ? /^\d+$/ : new RegExp(`^\\d+\\.\\d{${digits}}$`)

  test('500 seeded cases satisfy every invariant', () => {
    const seed = 20260905
    const random = mulberry32(seed)
    const pick = <T>(list: readonly T[]) =>
      list[Math.floor(random() * list.length)]!
    const price = (digits: number) => {
      const units = Math.floor(random() * 5000) + 1
      return new Decimal(units).div(new Decimal(10).pow(digits)).toFixed(digits)
    }

    for (let round = 0; round < 500; round++) {
      const [currencyCode, digits] = pick(currencies)
      const taxRounding = pick(['line', 'invoice'] as const)
      const roundingMode = pick(['half_up', 'down', 'up'] as const)
      const opts: CalcOptions = { currencyCode, taxRounding, roundingMode }
      const lineCount = Math.floor(random() * 5) + 1
      const items: CalcItem[] = []
      for (let i = 0; i < lineCount; i++) {
        const rateCount = Math.floor(random() * 3)
        const taxRates = Array.from({ length: rateCount }, (_, index) =>
          rate(`R${index}`, pick(rates), { sortOrder: index })
        )
        const type = pick(['exclusive', 'inclusive'] as const)
        const discounts: CalcDiscount[] =
          random() < 0.3
            ? [
                discount(
                  'D',
                  pick(['percentage', 'flat'] as const),
                  pick(['5', '10', '1.5']),
                  type === 'inclusive'
                    ? 'after_tax'
                    : pick(['before_tax', 'after_tax'] as const)
                )
              ]
            : []
        items.push(
          line(price(digits), Math.floor(random() * 20) + 1, taxRates, {
            taxCalculationType: type,
            discounts,
            id: `l${i}`
          })
        )
      }

      const label = `seed ${seed} round ${round} ${JSON.stringify({ opts, items })}`
      const r = calculate(items, opts)
      const re = scaleRe(digits)
      const money = (value: string) => new Decimal(value)

      const strings = [
        r.overall.total,
        r.overall.item.subtotal,
        r.overall.item.totalDiscount,
        r.overall.item.totalTax,
        ...r.overall.taxBreakdown.flatMap(t => [t.taxable, t.amount]),
        ...r.itemsWithTotal.flatMap(i => [
          i.subtotal,
          i.totalDiscount,
          i.totalTax,
          i.total,
          ...i.taxComponents.flatMap(c => [c.taxable, c.amount])
        ])
      ]
      for (const value of strings) {
        expect([label, value]).toEqual([label, expect.stringMatching(re)])
        expect(money(value).isNegative()).toBe(false)
      }

      const breakdownTax = r.overall.taxBreakdown.reduce(
        (acc, t) => acc.plus(t.amount),
        new Decimal(0)
      )
      expect([label, breakdownTax.toFixed(digits)]).toEqual([
        label,
        r.overall.item.totalTax
      ])

      const afterTaxDiscount = r.itemsWithTotal
        .filter(i => i.taxCalculationType === 'exclusive')
        .reduce((acc, i) => acc.plus(i.afterTaxDiscount), new Decimal(0))
      expect([
        label,
        money(r.overall.item.subtotal)
          .plus(r.overall.item.totalTax)
          .minus(afterTaxDiscount)
          .toFixed(digits)
      ]).toEqual([label, r.overall.total])

      if (taxRounding === 'line') {
        const sum = (key: 'total' | 'totalTax' | 'subtotal') =>
          r.itemsWithTotal
            .reduce((acc, i) => acc.plus(i[key]), new Decimal(0))
            .toFixed(digits)
        expect([label, sum('total')]).toEqual([label, r.overall.total])
        expect([label, sum('totalTax')]).toEqual([
          label,
          r.overall.item.totalTax
        ])
        expect([label, sum('subtotal')]).toEqual([
          label,
          r.overall.item.subtotal
        ])
      } else {
        const lineTax = r.itemsWithTotal.reduce(
          (acc, i) => acc.plus(i.totalTax),
          new Decimal(0)
        )
        const unit = new Decimal(1).div(new Decimal(10).pow(digits))
        const slack = unit.mul(r.itemsWithTotal.length).mul(3)
        expect(lineTax.minus(r.overall.item.totalTax).abs().lte(slack)).toBe(
          true
        )
      }

      for (const item of r.itemsWithTotal) {
        const componentSum = item.taxComponents.reduce(
          (acc, c) => acc.plus(c.amount),
          new Decimal(0)
        )
        expect([label, componentSum.toFixed(digits)]).toEqual([
          label,
          item.totalTax
        ])
      }

      const again = calculate(
        r.itemsWithTotal.map(i =>
          line(i.price, i.quantity, i.taxRates, {
            discounts: i.discounts,
            taxCalculationType: i.taxCalculationType,
            id: i.id
          })
        ),
        opts
      )
      expect(again.overall).toEqual(r.overall)
    }
  })
})
