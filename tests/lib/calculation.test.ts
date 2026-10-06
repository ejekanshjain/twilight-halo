import { describe, expect, test } from 'bun:test'
import Decimal from 'decimal.js'
import {
  calculate,
  type CalcCharge,
  type CalcDiscount,
  type CalcItem,
  type CalcOptions,
  type CalcTaxRate
} from '~/lib/calculation'
import { AppError } from '~/lib/errors'
import { money } from '~/lib/money'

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

  test('rejects a negative discount value', () => {
    expect(() =>
      calculate(
        [
          line('10', 1, [], {
            discounts: [discount('Bad', 'flat', '-1', 'before_tax')]
          })
        ],
        usd
      )
    ).toThrow(AppError)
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

describe('after-tax discounts are capped at the header', () => {
  const invoiceUsd: CalcOptions = { ...usd, taxRounding: 'invoice' }
  const comped = () =>
    Array.from({ length: 3 }, (_, index) =>
      line('8.95', 1, [rate('VAT', '10')], {
        id: `l${index}`,
        discounts: [discount('Comp', 'percentage', '100', 'after_tax')]
      })
    )

  test('a full comp under the invoice policy settles at zero, never below', () => {
    // Each line rounds 0.895 up to 0.90 and clears 9.85. The header rounds
    // 2.685 once to 2.69, so the three line discounts exceed what it owes.
    const r = calculate(comped(), invoiceUsd)
    expect(r.overall.item.subtotal).toBe('26.85')
    expect(r.overall.item.totalTax).toBe('2.69')
    expect(r.overall.total).toBe('0.00')
    // 29.55 was cleared line by line; 29.54 is what the header actually owed.
    expect(r.overall.item.totalDiscount).toBe('29.54')
    expect(r.itemsWithTotal.map(i => i.total)).toEqual(['0.00', '0.00', '0.00'])
  })

  test('the line policy needs no cap and reports the full discount', () => {
    const r = calculate(comped(), usd)
    expect(r.overall.item.totalTax).toBe('2.70')
    expect(r.overall.total).toBe('0.00')
    expect(r.overall.item.totalDiscount).toBe('29.55')
  })

  test('a comp alongside an inclusive line leaves that line untouched', () => {
    const r = calculate(
      [...comped(), inclusive('12.00', 1, [rate('VAT', '20')])],
      invoiceUsd
    )
    // The inclusive line keeps its sticker price: the exclusive comp is
    // capped against the exclusive side alone.
    expect(r.overall.total).toBe('12.00')
    expect(r.overall.item.totalDiscount).toBe('29.54')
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

describe('order charges', () => {
  const charge = (
    value: string,
    extra: Partial<CalcCharge> = {}
  ): CalcCharge => ({
    id: 'c1',
    name: 'Service charge',
    type: 'percentage',
    value,
    apply: 'before_tax',
    taxCalculationType: 'exclusive',
    taxRates: [],
    ...extra
  })

  test('India: 10% before tax, taxed with the same GST class', () => {
    const r = calculate([line('150.00', 2, gst())], inr, [
      charge('10', { taxRates: gst() })
    ])
    expect(r.overall.item.subtotal).toBe('300.00')
    expect(r.overall.item.totalTax).toBe('15.00')
    expect(r.overall.charge.subtotal).toBe('30.00')
    expect(r.overall.charge.totalTax).toBe('1.50')
    expect(r.overall.subtotal).toBe('330.00')
    expect(r.overall.totalTax).toBe('16.50')
    expect(r.overall.total).toBe('346.50')

    const [applied] = r.chargesWithTotal
    expect(applied!.amount).toBe('30.00')
    expect(applied!.subtotal).toBe('30.00')
    expect(applied!.totalTax).toBe('1.50')
    expect(applied!.total).toBe('31.50')

    // One printed row per rate, items and charge together.
    expect(r.overall.taxBreakdown).toEqual([
      { name: 'CGST', rate: '2.5', taxable: '330.00', amount: '8.25' },
      { name: 'SGST', rate: '2.5', taxable: '330.00', amount: '8.25' }
    ])
  })

  test('United Kingdom: 12.5% after tax on an inclusive bill', () => {
    const gbp: CalcOptions = { ...usd, taxRounding: 'invoice' }
    const r = calculate([inclusive('24.00', 1, [rate('VAT', '20')])], gbp, [
      charge('12.5', {
        apply: 'after_tax',
        taxCalculationType: 'inclusive',
        taxRates: [rate('VAT', '20')]
      })
    ])
    expect(r.overall.item.subtotal).toBe('20.00')
    expect(r.overall.item.totalTax).toBe('4.00')
    // The guest pays 24.00 plus 3.00, which is what the menu promised.
    expect(r.chargesWithTotal[0]!.amount).toBe('3.00')
    expect(r.overall.charge.subtotal).toBe('2.50')
    expect(r.overall.charge.totalTax).toBe('0.50')
    expect(r.overall.subtotal).toBe('22.50')
    expect(r.overall.totalTax).toBe('4.50')
    expect(r.overall.total).toBe('27.00')
  })

  test('United States: a flat untaxed fee', () => {
    const r = calculate([line('9.99', 3, [rate('Sales', '8.25')])], usd, [
      charge('1.50', { type: 'flat', name: 'Packaging fee' })
    ])
    expect(r.overall.item.subtotal).toBe('29.97')
    expect(r.overall.item.totalTax).toBe('2.47')
    expect(r.overall.charge.subtotal).toBe('1.50')
    expect(r.overall.charge.totalTax).toBe('0.00')
    expect(r.overall.subtotal).toBe('31.47')
    expect(r.overall.total).toBe('33.94')
    expect(r.chargesWithTotal[0]!.taxComponents).toEqual([])
  })

  test('Japan: zero decimals, rounded down, one rounding per rate', () => {
    const jp: CalcOptions = {
      ...jpy,
      taxRounding: 'invoice',
      roundingMode: 'down'
    }
    const r = calculate([line('1234', 2, [rate('CT', '10')])], jp, [
      charge('10', { taxRates: [rate('CT', '10')] })
    ])
    expect(r.overall.item.subtotal).toBe('2468')
    expect(r.overall.item.totalTax).toBe('246')
    // 10% of 2468 is 246.8, taken down to 246.
    expect(r.chargesWithTotal[0]!.amount).toBe('246')
    // Items and charge share the 10% rate, so it is rounded once: 10% of
    // 2714 is 271.4, down to 271. Rounding each side alone would print 270.
    expect(r.overall.taxBreakdown).toEqual([
      { name: 'CT', rate: '10', taxable: '2714', amount: '271' }
    ])
    expect(r.overall.charge.totalTax).toBe('25')
    expect(r.overall.subtotal).toBe('2714')
    expect(r.overall.totalTax).toBe('271')
    expect(r.overall.total).toBe('2985')
  })

  test('Kuwait keeps three decimals on the charge', () => {
    const r = calculate([line('3.333', 1)], kwd, [charge('10')])
    expect(r.chargesWithTotal[0]!.amount).toBe('0.333')
    expect(r.overall.total).toBe('3.666')
  })

  test('the rounding mode reaches the charge', () => {
    const at = (roundingMode: CalcOptions['roundingMode']) =>
      calculate([line('0.05', 1)], { ...usd, roundingMode }, [charge('10')])
        .chargesWithTotal[0]!.amount
    expect(at('half_up')).toBe('0.01')
    expect(at('down')).toBe('0.00')
    expect(at('up')).toBe('0.01')
  })

  test('before tax ignores an after-tax item discount; after tax includes it', () => {
    const items = () => [
      line('100.00', 1, [rate('VAT', '10')], {
        discounts: [
          discount('Before', 'flat', '20', 'before_tax'),
          discount('After', 'flat', '10', 'after_tax', 1)
        ]
      })
    ]
    // Items: 100 less 20 leaves 80 taxable, 8 tax, 88 due, less 10 is 78.
    const before = calculate(items(), usd, [charge('10')])
    expect(before.overall.item.subtotal).toBe('80.00')
    expect(before.chargesWithTotal[0]!.amount).toBe('8.00')
    expect(before.overall.total).toBe('86.00')

    const after = calculate(items(), usd, [
      charge('10', { apply: 'after_tax' })
    ])
    expect(after.chargesWithTotal[0]!.amount).toBe('7.80')
    expect(after.overall.total).toBe('85.80')
  })

  test('an inclusive charge keeps its amount and splits the tax inside it', () => {
    const r = calculate([line('10.00', 1)], inr, [
      charge('100.00', {
        type: 'flat',
        taxCalculationType: 'inclusive',
        taxRates: [rate('GST', '18')]
      })
    ])
    const [applied] = r.chargesWithTotal
    expect(applied!.amount).toBe('100.00')
    expect(applied!.subtotal).toBe('84.75')
    expect(applied!.totalTax).toBe('15.25')
    expect(applied!.total).toBe('100.00')
    expect(r.overall.total).toBe('110.00')
    // The breakdown's taxable base is the charge's net, not its gross.
    expect(r.overall.taxBreakdown).toEqual([
      { name: 'GST', rate: '18', taxable: '84.75', amount: '15.25' }
    ])
  })

  test('charge tax and item tax at one rate share a single rounding under invoice', () => {
    const invoiceUsd: CalcOptions = { ...usd, taxRounding: 'invoice' }
    const r = calculate([line('8.95', 1, [rate('VAT', '10')])], invoiceUsd, [
      charge('50', { taxRates: [rate('VAT', '10')] })
    ])
    // Items raw 0.895, charge 4.48 raw 0.448. One rounding of 1.343 gives
    // 1.34, where rounding each side alone would give 0.90 + 0.45 = 1.35.
    expect(r.chargesWithTotal[0]!.amount).toBe('4.48')
    expect(r.overall.item.totalTax).toBe('0.90')
    expect(r.overall.charge.totalTax).toBe('0.44')
    expect(r.overall.taxBreakdown).toEqual([
      { name: 'VAT', rate: '10', taxable: '13.43', amount: '1.34' }
    ])
    expect(r.overall.totalTax).toBe('1.34')
    expect(r.overall.total).toBe('14.77')
  })

  test('an inclusive charge split over two rates never taxes past its own amount', () => {
    for (const roundingMode of ['up', 'half_up', 'down'] as const) {
      const r = calculate([line('0.10', 1)], { ...usd, roundingMode }, [
        charge('10', {
          taxCalculationType: 'inclusive',
          taxRates: gst()
        })
      ])
      const [applied] = r.chargesWithTotal
      expect(applied!.amount).toBe('0.01')
      // Rounding CGST and SGST up would take 0.02 out of 0.01.
      expect(money(applied!.subtotal).isNegative()).toBe(false)
      expect(money(applied!.totalTax).lte(applied!.amount)).toBe(true)
      expect(money(r.overall.charge.subtotal).isNegative()).toBe(false)
    }
    // The same guard holds for an inclusive item line.
    const item = calculate([inclusive('0.01', 1, gst())], {
      ...usd,
      roundingMode: 'up'
    })
    expect(item.overall.item.subtotal).toBe('0.01')
    expect(item.overall.item.totalTax).toBe('0.00')
  })

  test('several charges at one rate are rounded once under invoice, per line under line', () => {
    const fees = () => [
      charge('8.95', { id: 'a', type: 'flat', taxRates: [rate('VAT', '10')] }),
      charge('8.95', {
        id: 'b',
        name: 'Packaging fee',
        type: 'flat',
        taxRates: [rate('VAT', '10')]
      })
    ]
    // 0.895 twice: each rounds to 0.90, the exact sum 1.79 rounds to 1.79.
    const perLine = calculate([line('1.00', 1)], usd, fees())
    expect(perLine.overall.charge.totalTax).toBe('1.80')
    expect(perLine.overall.total).toBe('20.70')

    const once = calculate(
      [line('1.00', 1)],
      { ...usd, taxRounding: 'invoice' },
      fees()
    )
    expect(once.overall.charge.totalTax).toBe('1.79')
    expect(once.overall.total).toBe('20.69')
  })

  test('tiny inclusive amounts over several rates never go negative under invoice rounding', () => {
    const upInvoice: CalcOptions = {
      ...usd,
      taxRounding: 'invoice',
      roundingMode: 'up'
    }
    // A 0.01 charge with 9% + 9% inside it, next to a normal item.
    const tiny = calculate([line('10.00', 1)], upInvoice, [
      charge('0.01', {
        type: 'flat',
        taxCalculationType: 'inclusive',
        taxRates: [rate('CGST', '9'), rate('SGST', '9', { sortOrder: 1 })]
      })
    ])
    expect(tiny.overall.charge.subtotal).toBe('0.01')
    expect(tiny.overall.charge.totalTax).toBe('0.00')
    expect(tiny.overall.total).toBe('10.01')

    // A 1 yen inclusive item at three rates.
    const yen = calculate(
      [
        inclusive('1', 1, [
          rate('A', '5'),
          rate('B', '5', { sortOrder: 1 }),
          rate('C', '5', { sortOrder: 2 })
        ])
      ],
      { ...jpy, taxRounding: 'invoice', roundingMode: 'up' }
    )
    expect(yen.overall.item.subtotal).toBe('1')
    expect(yen.overall.total).toBe('1')

    // A tiny inclusive line beside a large one sharing none of its rates.
    const mixed = calculate(
      [
        inclusive('0.01', 1, [
          rate('CGST', '9'),
          rate('SGST', '9', { sortOrder: 1 })
        ]),
        inclusive('100.00', 1, [rate('VAT', '20')])
      ],
      upInvoice
    )
    for (const row of mixed.overall.taxBreakdown) {
      expect(money(row.taxable).isNegative()).toBe(false)
    }
    expect(mixed.overall.total).toBe('100.01')
  })

  test('fuzz: tiny inclusive lines and charges keep every figure non-negative', () => {
    const random = mulberry32(20260916)
    const pick = <T>(list: readonly T[]) =>
      list[Math.floor(random() * list.length)]!
    for (let round = 0; round < 3000; round++) {
      const [currencyCode, digits] = pick([
        ['USD', 2],
        ['JPY', 0]
      ] as const)
      const unit = new Decimal(1).div(new Decimal(10).pow(digits))
      const tinyPrice = () =>
        unit.mul(Math.floor(random() * 3) + 1).toFixed(digits)
      const rates = () =>
        Array.from({ length: Math.floor(random() * 3) + 1 }, (_, index) =>
          rate(`R${index}`, pick(['5', '9', '14', '28']), { sortOrder: index })
        )
      const opts: CalcOptions = {
        currencyCode,
        taxRounding: pick(['line', 'invoice'] as const),
        roundingMode: pick(['half_up', 'down', 'up'] as const)
      }
      const items = Array.from(
        { length: Math.floor(random() * 3) + 1 },
        (_, index) =>
          line(random() < 0.5 ? tinyPrice() : '100', 1, rates(), {
            id: `l${index}`,
            taxCalculationType: pick(['inclusive', 'exclusive'] as const)
          })
      )
      const charges = Array.from(
        { length: Math.floor(random() * 3) },
        (_, index) =>
          charge(random() < 0.5 ? tinyPrice() : '10', {
            id: `c${index}`,
            type: random() < 0.5 ? 'flat' : 'percentage',
            taxCalculationType: pick(['inclusive', 'exclusive'] as const),
            taxRates: rates()
          })
      )
      const r = calculate(items, opts, charges)
      const label = JSON.stringify({ opts, items, charges })
      const figures = [
        r.overall.subtotal,
        r.overall.totalTax,
        r.overall.total,
        r.overall.item.subtotal,
        r.overall.charge.subtotal,
        r.overall.charge.totalTax,
        ...r.overall.taxBreakdown.flatMap(t => [t.taxable, t.amount]),
        ...r.chargesWithTotal.flatMap(c => [c.subtotal, c.totalTax])
      ]
      for (const value of figures) {
        expect([label, money(value).isNegative()]).toEqual([label, false])
      }
      expect([
        label,
        r.overall.taxBreakdown
          .reduce((acc, t) => acc.add(t.amount), money(0))
          .toFixed(digits)
      ]).toEqual([label, r.overall.totalTax])
    }
  })

  test('a comp on the items never takes anything off a charge', () => {
    const invoiceUsd: CalcOptions = { ...usd, taxRounding: 'invoice' }
    const comped = Array.from({ length: 3 }, (_, index) =>
      line('0.05', 1, [rate('VAT', '10')], {
        id: `l${index}`,
        discounts: [discount('Comp', 'percentage', '100', 'after_tax')]
      })
    )
    const r = calculate(comped, invoiceUsd, [charge('1.00', { type: 'flat' })])
    expect(r.overall.total).toBe('1.00')
    expect(r.overall.charge.subtotal).toBe('1.00')
  })

  test('a zero charge still reports a row and moves nothing', () => {
    const r = calculate([line('10.00', 1)], usd, [charge('0')])
    expect(r.chargesWithTotal).toHaveLength(1)
    expect(r.chargesWithTotal[0]!.amount).toBe('0.00')
    expect(r.overall.charge.subtotal).toBe('0.00')
    expect(r.overall.total).toBe('10.00')
  })

  test('a charge on an order whose items are all discounted away is zero', () => {
    const r = calculate(
      [
        line('10.00', 1, [], {
          discounts: [discount('Comp', 'percentage', '100', 'before_tax')]
        })
      ],
      usd,
      [charge('10')]
    )
    expect(r.overall.item.subtotal).toBe('0.00')
    expect(r.chargesWithTotal[0]!.amount).toBe('0.00')
    expect(r.overall.total).toBe('0.00')
  })

  test('charge tax components carry only the rate fields', () => {
    const row = {
      ...rate('VAT', '20'),
      // A database row arrives with more than the engine needs.
      id: 'tax_rate_1',
      createdAt: new Date()
    }
    const r = calculate([line('100.00', 1)], usd, [
      charge('10', { taxRates: [row] })
    ])
    expect(r.chargesWithTotal[0]!.taxComponents).toEqual([
      {
        sortOrder: 0,
        name: 'VAT',
        rate: '20',
        exemptionType: 'none',
        exemptionValue: '0',
        taxable: '10.00',
        amount: '2.00'
      }
    ])
  })

  test('rejects a negative value, an over-scale flat amount, and a rate past the ceiling', () => {
    const items = [line('10.00', 1)]
    expect(() => calculate(items, usd, [charge('-5')])).toThrow(AppError)
    expect(() =>
      calculate(items, usd, [charge('1.005', { type: 'flat' })])
    ).toThrow(AppError)
    expect(() => calculate(items, usd, [charge('100.01')])).toThrow(AppError)
    expect(() =>
      calculate(items, usd, [
        charge('10', { apply: 'on_items' as CalcCharge['apply'] })
      ])
    ).toThrow(AppError)
    expect(() => calculate(items, usd, [charge('100')])).not.toThrow()
    // A flat charge that pushes the header past the money ceiling is refused.
    expect(() =>
      calculate([line('9999999999.99', 1)], usd, [
        charge('1.00', { type: 'flat' })
      ])
    ).toThrow(AppError)
  })

  test('no charges reproduces the item-only result', () => {
    const items = [line('9.99', 3, gst())]
    const withNone = calculate(items, usd)
    expect(calculate(items, usd, [] as CalcCharge[])).toEqual(withNone)
    expect(withNone.chargesWithTotal).toEqual([])
    expect(withNone.overall.charge).toEqual({
      subtotal: '0.00',
      totalTax: '0.00'
    })
    expect(withNone.overall.subtotal).toBe(withNone.overall.item.subtotal)
    expect(withNone.overall.totalTax).toBe(withNone.overall.item.totalTax)
  })
})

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
      // A fifth of the rounds comp every line in full at one shared rate: the
      // shape where line-rounded tax and header-rounded tax part ways and the
      // header after-tax discount cap has to hold the total at zero or above.
      if (random() < 0.2) {
        const shared = [rate('VAT', pick(['8.25', '10', '12', '18']))]
        for (let i = 0; i < lineCount; i++) {
          items.push(
            line(price(digits), 1, shared, {
              id: `l${i}`,
              discounts: [discount('Comp', 'percentage', '100', 'after_tax')]
            })
          )
        }
      }
      for (let i = items.length; i < lineCount; i++) {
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
                  // 100 reaches the full comp that exposes the header cap.
                  pick(['5', '10', '1.5', '100']),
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

      const chargeCount = random() < 0.5 ? 0 : Math.floor(random() * 3) + 1
      const charges: CalcCharge[] = Array.from(
        { length: chargeCount },
        (_, index) => {
          const type = pick(['percentage', 'flat'] as const)
          const rateCount = Math.floor(random() * 3)
          return {
            id: `c${index}`,
            name: `C${index}`,
            type,
            value:
              type === 'flat'
                ? price(digits)
                : pick(['0', '2.5', '10', '12.5', '100']),
            apply: pick(['before_tax', 'after_tax'] as const),
            taxCalculationType: pick(['exclusive', 'inclusive'] as const),
            // Charges share rate names with the items, so the breakdown
            // merges both origins onto one row.
            taxRates: Array.from({ length: rateCount }, (_, r) =>
              rate(`R${r}`, pick(rates), { sortOrder: r })
            )
          }
        }
      )

      const label = `seed ${seed} round ${round} ${JSON.stringify({ opts, items, charges })}`
      const r = calculate(items, opts, charges)
      const re = scaleRe(digits)
      const money = (value: string) => new Decimal(value)

      const strings = [
        r.overall.total,
        r.overall.subtotal,
        r.overall.totalTax,
        r.overall.item.subtotal,
        r.overall.item.totalDiscount,
        r.overall.item.totalTax,
        r.overall.charge.subtotal,
        r.overall.charge.totalTax,
        ...r.chargesWithTotal.flatMap(c => [
          c.amount,
          c.subtotal,
          c.totalTax,
          c.total,
          ...c.taxComponents.flatMap(t => [t.taxable, t.amount])
        ]),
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

      const sumOf = (values: readonly string[]) =>
        values.reduce((acc, v) => acc.plus(v), new Decimal(0))

      // The printed breakdown is the whole tax, items and charges together.
      expect([
        label,
        sumOf(r.overall.taxBreakdown.map(t => t.amount)).toFixed(digits)
      ]).toEqual([label, r.overall.totalTax])
      expect([
        label,
        money(r.overall.item.subtotal)
          .plus(r.overall.charge.subtotal)
          .toFixed(digits),
        money(r.overall.item.totalTax)
          .plus(r.overall.charge.totalTax)
          .toFixed(digits)
      ]).toEqual([label, r.overall.subtotal, r.overall.totalTax])

      // An exclusive after-tax discount that cleared its line can exceed what
      // the header owes, because the header rounds tax on its own. The engine
      // caps it and takes the overshoot off the reported discount, so the
      // discount the header actually applied is recoverable from that gap.
      const overshoot = sumOf(r.itemsWithTotal.map(i => i.totalDiscount)).minus(
        r.overall.item.totalDiscount
      )
      expect([label, overshoot.isNegative()]).toEqual([label, false])
      const afterTaxDiscount = sumOf(
        r.itemsWithTotal
          .filter(i => i.taxCalculationType === 'exclusive')
          .map(i => i.afterTaxDiscount)
      ).minus(overshoot)
      const itemTotal = money(r.overall.item.subtotal)
        .plus(r.overall.item.totalTax)
        .minus(afterTaxDiscount)
      // Charges carry no discounts, so they add their net and their tax.
      expect([
        label,
        itemTotal
          .plus(r.overall.charge.subtotal)
          .plus(r.overall.charge.totalTax)
          .toFixed(digits)
      ]).toEqual([label, r.overall.total])

      // A percentage charge is taken on the finished item figures.
      const decimalMode = {
        half_up: Decimal.ROUND_HALF_UP,
        down: Decimal.ROUND_DOWN,
        up: Decimal.ROUND_UP
      }[roundingMode]
      // The charges are priced from an item-only header whose after-tax
      // discount cap can differ from the document's under `invoice`, so the
      // base is only recoverable from the output when no cap can apply.
      const capCanApply =
        taxRounding === 'invoice' &&
        r.itemsWithTotal.some(
          i =>
            i.taxCalculationType === 'exclusive' &&
            !money(i.afterTaxDiscount).isZero()
        )
      for (const applied of capCanApply ? [] : r.chargesWithTotal) {
        const expected =
          applied.type === 'flat'
            ? money(applied.value)
            : (applied.apply === 'before_tax'
                ? money(r.overall.item.subtotal)
                : itemTotal
              )
                .mul(applied.value)
                .div(100)
                .toDecimalPlaces(digits, decimalMode)
        expect([label, applied.amount]).toEqual([
          label,
          expected.toFixed(digits)
        ])
        const gross =
          applied.taxCalculationType === 'inclusive'
            ? money(applied.subtotal).plus(applied.totalTax)
            : money(applied.subtotal)
        expect([label, gross.toFixed(digits)]).toEqual([label, applied.amount])
      }

      const lines = [...r.itemsWithTotal, ...r.chargesWithTotal]
      if (taxRounding === 'line') {
        const sum = (key: 'total' | 'totalTax' | 'subtotal') =>
          sumOf(lines.map(l => l[key])).toFixed(digits)
        expect([label, sum('total')]).toEqual([label, r.overall.total])
        expect([label, sum('totalTax')]).toEqual([label, r.overall.totalTax])
        expect([label, sum('subtotal')]).toEqual([label, r.overall.subtotal])
      } else {
        const lineTax = sumOf(lines.map(l => l.totalTax))
        const unit = new Decimal(1).div(new Decimal(10).pow(digits))
        const slack = unit.mul(lines.length).mul(3)
        expect(lineTax.minus(r.overall.totalTax).abs().lte(slack)).toBe(true)
      }

      for (const entry of lines) {
        expect([
          label,
          sumOf(entry.taxComponents.map(c => c.amount)).toFixed(digits)
        ]).toEqual([label, entry.totalTax])
      }

      const again = calculate(
        r.itemsWithTotal.map(i =>
          line(i.price, i.quantity, i.taxRates, {
            discounts: i.discounts,
            taxCalculationType: i.taxCalculationType,
            id: i.id
          })
        ),
        opts,
        charges
      )
      expect(again.overall).toEqual(r.overall)
    }
  })
})
