import type Decimal from 'decimal.js'
import type { TaxRounding } from './country'
import { currencyDigits } from './currency'
import { AppError, AppErrorCode } from './errors'
import {
  assertMoneyBound,
  isAtScale,
  money,
  moneyString,
  roundMoney,
  type RoundingMode
} from './money'

/**
 * Transaction math for orders and invoices.
 *
 * Every amount that leaves this module is a fixed-notation string at the
 * currency's minor digits. Rounding happens once per component from the
 * unrounded base and sums are never rounded, so header totals equal the sums
 * of what they are built from.
 *
 * Two tax rounding policies exist because the target markets disagree:
 * - `line`: each line's components are rounded and the header sums lines.
 *   Everything on the page adds up.
 * - `invoice`: raw components are accumulated per `(name, rate)` across lines
 *   and rounded once at the header, which Japan requires and the US and UK
 *   expect. Line-level tax values are then informational.
 *
 * Under both policies inclusive lines keep their sticker total exactly.
 */
export type CalcDiscountType = 'percentage' | 'flat'
export type CalcDiscountApply = 'before_tax' | 'after_tax'
export type CalcTaxCalculationType = 'inclusive' | 'exclusive'
export type CalcTaxExemptionType = 'none' | 'percentage' | 'amount'

export type CalcTaxRate = {
  sortOrder: number
  name: string
  /** Percentage, e.g. `'8.25'`. */
  rate: string
  exemptionType: CalcTaxExemptionType
  exemptionValue: string
}

export type CalcDiscount = {
  sortOrder: number
  name: string
  type: CalcDiscountType
  value: string
  apply: CalcDiscountApply
}

export type CalcItem = {
  id: string
  /** Unit price at the currency scale. Add-ons are already included. */
  price: string
  quantity: number
  discounts: CalcDiscount[]
  taxCalculationType: CalcTaxCalculationType
  taxRates: CalcTaxRate[]
}

export type CalcTaxComponent = {
  name: string
  rate: string
  taxable: string
  amount: string
}

/** A line's tax rate with the taxable base and amount computed for it. */
export type CalcLineTaxRate = CalcTaxRate & {
  taxable: string
  amount: string
}

export type CalcItemResult<T extends CalcItem> = T & {
  subtotal: string
  totalDiscount: string
  beforeTaxDiscount: string
  afterTaxDiscount: string
  totalTax: string
  total: string
  taxComponents: CalcLineTaxRate[]
}

export type CalcOptions = {
  currencyCode: string
  taxRounding: TaxRounding
  roundingMode: RoundingMode
}

export type CalcResult<T extends CalcItem> = {
  overall: {
    item: {
      subtotal: string
      totalDiscount: string
      totalTax: string
    }
    total: string
    taxBreakdown: CalcTaxComponent[]
    discountBreakdown: { name: string; amount: string }[]
  }
  itemsWithTotal: CalcItemResult<T>[]
  currencyCode: string
  digits: number
  taxRounding: TaxRounding
  roundingMode: RoundingMode
}

type RateComponent = {
  key: string
  rate: CalcTaxRate
  raw: Decimal
  rounded: Decimal
  taxable: Decimal
}

type LineComputation<T extends CalcItem> = {
  item: T
  inclusive: boolean
  /** Exclusive: taxable base. Inclusive: sticker total after discounts. */
  base: Decimal
  beforeTaxDiscount: Decimal
  afterTaxDiscount: Decimal
  components: RateComponent[]
  lineTax: Decimal
  discounts: { name: string; amount: Decimal }[]
}

type Bucket = {
  name: string
  rate: string
  /** Exclusive taxable bases, exact under both policies. */
  taxableExcl: Decimal
  /** Inclusive line nets as each line rounded them; exact under `line` only. */
  taxableInclLine: Decimal
  rawExcl: Decimal
  rawIncl: Decimal
  roundedExcl: Decimal
  roundedIncl: Decimal
  /** Inclusive contributions by line, for the header allocation under `invoice`. */
  inclusive: { lineIndex: number; raw: Decimal }[]
}

const ZERO = money(0)

function rateKey(rate: CalcTaxRate) {
  return `${rate.name} ${money(rate.rate).toString()}`
}

function assertPositiveInteger(value: number, id: string) {
  if (!Number.isInteger(value) || value < 1) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      `Quantity for item ${id} must be a whole number of 1 or more.`
    )
  }
}

/**
 * Compute totals for a set of lines in one currency.
 *
 * Throws `AppError` for prices below the currency scale, non-integer
 * quantities, negative values, before-tax discounts or exemptions on inclusive
 * lines, unknown currencies, and header totals past `MAX_MONEY_AMOUNT`.
 */
export function calculate<T extends CalcItem>(
  items: readonly T[],
  options: CalcOptions
): CalcResult<T> {
  const { currencyCode, taxRounding, roundingMode } = options
  const digits = currencyDigits(currencyCode)
  const round = (value: Decimal) => roundMoney(value, digits, roundingMode)
  const str = (value: Decimal) => moneyString(value, digits)

  const lines = items.map(item =>
    computeLine(item, { currencyCode, digits, round })
  )

  // Header accumulation per (name, rate). Inclusive and exclusive
  // contributions stay apart until the end: each pricing style gets its own
  // single rounding under the invoice policy, so collected tax equals
  // reported tax.
  const buckets = new Map<string, Bucket>()
  const discountBuckets = new Map<string, Decimal>()

  lines.forEach((line, lineIndex) => {
    for (const component of line.components) {
      let bucket = buckets.get(component.key)
      if (!bucket) {
        bucket = {
          name: component.rate.name,
          rate: component.rate.rate,
          taxableExcl: ZERO,
          taxableInclLine: ZERO,
          rawExcl: ZERO,
          rawIncl: ZERO,
          roundedExcl: ZERO,
          roundedIncl: ZERO,
          inclusive: []
        }
        buckets.set(component.key, bucket)
      }
      if (line.inclusive) {
        bucket.taxableInclLine = bucket.taxableInclLine.add(component.taxable)
        bucket.rawIncl = bucket.rawIncl.add(component.raw)
        bucket.roundedIncl = bucket.roundedIncl.add(component.rounded)
        bucket.inclusive.push({ lineIndex, raw: component.raw })
      } else {
        bucket.taxableExcl = bucket.taxableExcl.add(component.taxable)
        bucket.rawExcl = bucket.rawExcl.add(component.raw)
        bucket.roundedExcl = bucket.roundedExcl.add(component.rounded)
      }
    }
    for (const discount of line.discounts) {
      discountBuckets.set(
        discount.name,
        (discountBuckets.get(discount.name) ?? ZERO).add(discount.amount)
      )
    }
  })

  const amounts = Array.from(buckets.values(), bucket => ({
    bucket,
    excl: taxRounding === 'line' ? bucket.roundedExcl : round(bucket.rawExcl),
    incl: taxRounding === 'line' ? bucket.roundedIncl : round(bucket.rawIncl)
  }))

  // Under `invoice` an inclusive line's tax is decided at the header, so its
  // net is too. Allocate each bucket's single-rounded amount back across its
  // lines and read every net off `lineTotal - allocated tax`; the per-rate
  // taxable bases then add up to the header subtotal exactly. Under `line`
  // the line nets already do.
  const allocatedTax = lines.map(() => ZERO)
  if (taxRounding === 'invoice') {
    for (const { bucket, incl } of amounts) {
      const shares = allocate(
        incl,
        bucket.inclusive.map(entry => entry.raw),
        digits
      )
      bucket.inclusive.forEach((entry, index) => {
        allocatedTax[entry.lineIndex] = allocatedTax[entry.lineIndex]!.add(
          shares[index]!
        )
      })
    }
  }
  const inclusiveTaxable = (bucket: Bucket) => {
    if (taxRounding === 'line') return bucket.taxableInclLine
    let taxable = ZERO
    for (const lineIndex of new Set(bucket.inclusive.map(e => e.lineIndex))) {
      taxable = taxable.add(
        lines[lineIndex]!.base.sub(allocatedTax[lineIndex]!)
      )
    }
    return taxable
  }

  let taxExcl = ZERO
  let taxIncl = ZERO
  const taxBreakdown: CalcTaxComponent[] = []
  for (const { bucket, excl, incl } of amounts) {
    taxExcl = taxExcl.add(excl)
    taxIncl = taxIncl.add(incl)
    taxBreakdown.push({
      name: bucket.name,
      rate: bucket.rate,
      taxable: str(bucket.taxableExcl.add(inclusiveTaxable(bucket))),
      amount: str(excl.add(incl))
    })
  }

  let exclusiveBase = ZERO
  let exclusiveAfterDiscount = ZERO
  let inclusiveTotal = ZERO
  let totalDiscount = ZERO
  for (const line of lines) {
    totalDiscount = totalDiscount
      .add(line.beforeTaxDiscount)
      .add(line.afterTaxDiscount)
    if (line.inclusive) {
      inclusiveTotal = inclusiveTotal.add(line.base)
    } else {
      exclusiveBase = exclusiveBase.add(line.base)
      exclusiveAfterDiscount = exclusiveAfterDiscount.add(line.afterTaxDiscount)
    }
  }

  // Inclusive lines already contain their tax and their after-tax discount;
  // exclusive lines add tax and subtract the after-tax discount here.
  const totalTax = taxExcl.add(taxIncl)
  const subtotal = exclusiveBase.add(inclusiveTotal).sub(taxIncl)
  const total = exclusiveBase
    .sub(exclusiveAfterDiscount)
    .add(taxExcl)
    .add(inclusiveTotal)

  assertMoneyBound(total, 'This total')
  assertMoneyBound(subtotal, 'This subtotal')

  const itemsWithTotal = lines.map(line => {
    const lineTotal = line.inclusive
      ? line.base
      : line.base.add(line.lineTax).sub(line.afterTaxDiscount)
    const lineSubtotal = line.inclusive
      ? line.base.sub(line.lineTax)
      : line.base
    return {
      ...line.item,
      subtotal: str(lineSubtotal),
      totalDiscount: str(line.beforeTaxDiscount.add(line.afterTaxDiscount)),
      beforeTaxDiscount: str(line.beforeTaxDiscount),
      afterTaxDiscount: str(line.afterTaxDiscount),
      totalTax: str(line.lineTax),
      total: str(lineTotal),
      // Pick the rate fields by name. Callers pass database rows here, and a
      // row's id and timestamps must not ride along into a fresh insert.
      taxComponents: line.components.map(({ rate, taxable, rounded }) => ({
        sortOrder: rate.sortOrder,
        name: rate.name,
        rate: rate.rate,
        exemptionType: rate.exemptionType,
        exemptionValue: rate.exemptionValue,
        taxable: str(taxable),
        amount: str(rounded)
      }))
    }
  })

  return {
    overall: {
      item: {
        subtotal: str(subtotal),
        totalDiscount: str(totalDiscount),
        totalTax: str(totalTax)
      },
      total: str(total),
      taxBreakdown,
      discountBreakdown: Array.from(discountBuckets, ([name, amount]) => ({
        name,
        amount: str(amount)
      }))
    },
    itemsWithTotal,
    currencyCode,
    digits,
    taxRounding,
    roundingMode
  }
}

/**
 * Split an amount already at scale across weights, largest remainder. The
 * shares are at scale and add up to the amount exactly.
 */
function allocate(
  amount: Decimal,
  weights: readonly Decimal[],
  digits: number
): Decimal[] {
  if (weights.length === 0) return []
  const totalWeight = weights.reduce((acc, weight) => acc.add(weight), ZERO)
  if (totalWeight.isZero() || amount.isZero()) return weights.map(() => ZERO)

  const exact = weights.map(weight => amount.mul(weight).div(totalWeight))
  const shares = exact.map(value => roundMoney(value, digits, 'down'))
  const unit = money(1).div(money(10).pow(digits))
  let residual = amount.sub(shares.reduce((acc, share) => acc.add(share), ZERO))

  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value.sub(shares[index]!) }))
    .sort((a, b) => b.remainder.cmp(a.remainder) || a.index - b.index)
  for (const { index } of byRemainder) {
    if (residual.lte(0)) break
    shares[index] = shares[index]!.add(unit)
    residual = residual.sub(unit)
  }
  return shares
}

function computeLine<T extends CalcItem>(
  item: T,
  ctx: {
    currencyCode: string
    digits: number
    round: (value: Decimal) => Decimal
  }
): LineComputation<T> {
  const { round, digits, currencyCode } = ctx

  assertPositiveInteger(item.quantity, item.id)

  const unitPrice = money(item.price)
  if (unitPrice.isNegative()) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      `Price for item ${item.id} cannot be negative.`
    )
  }
  if (!isAtScale(unitPrice, digits)) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      `Price ${item.price} has more decimals than ${currencyCode} allows.`
    )
  }

  const gross = unitPrice.mul(item.quantity)
  const quantity = money(item.quantity)
  const inclusive = item.taxCalculationType === 'inclusive'

  const sortedDiscounts = item.discounts
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
  const beforeTax = sortedDiscounts.filter(d => d.apply === 'before_tax')
  const afterTax = sortedDiscounts.filter(d => d.apply === 'after_tax')
  const sortedRates = item.taxRates
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)

  for (const rate of sortedRates) {
    if (money(rate.rate).isNegative()) {
      throw new AppError(
        AppErrorCode.BAD_REQUEST,
        `Tax rate ${rate.name} cannot be negative.`
      )
    }
  }

  if (inclusive) {
    if (beforeTax.length) {
      throw new AppError(
        AppErrorCode.BAD_REQUEST,
        'Before-tax discounts cannot be applied to tax-inclusive prices.'
      )
    }
    if (sortedRates.some(rate => rate.exemptionType !== 'none')) {
      throw new AppError(
        AppErrorCode.BAD_REQUEST,
        'Tax exemptions cannot be applied to tax-inclusive prices.'
      )
    }
  }

  const discounts: { name: string; amount: Decimal }[] = []

  /** Apply discounts in order on a running base, each rounded, never below zero. */
  const applyDiscounts = (list: CalcDiscount[], startingBase: Decimal) => {
    let running = startingBase
    let applied = ZERO
    for (const discount of list) {
      const value = money(discount.value)
      if (value.isNegative()) {
        throw new AppError(
          AppErrorCode.BAD_REQUEST,
          `Discount ${discount.name} cannot be negative.`
        )
      }
      const requested =
        discount.type === 'percentage'
          ? round(running.mul(value).div(100))
          : round(value)
      const amount = requested.gt(running) ? running : requested
      running = running.sub(amount)
      applied = applied.add(amount)
      discounts.push({ name: discount.name, amount })
    }
    return applied
  }

  if (inclusive) {
    const afterTaxDiscount = applyDiscounts(afterTax, gross)
    const lineTotal = gross.sub(afterTaxDiscount)
    const rateSum = sortedRates.reduce(
      (acc, rate) => acc.add(money(rate.rate).div(100)),
      ZERO
    )
    const net = lineTotal.div(rateSum.add(1))
    const components: RateComponent[] = sortedRates.map(rate => {
      const raw = net.mul(money(rate.rate)).div(100)
      return {
        key: rateKey(rate),
        rate,
        raw,
        rounded: round(raw),
        taxable: ZERO
      }
    })
    const lineTax = components.reduce((acc, c) => acc.add(c.rounded), ZERO)
    // The taxable base shown per component is the line's net at scale.
    const lineSubtotal = lineTotal.sub(lineTax)
    for (const component of components) component.taxable = lineSubtotal
    return {
      item,
      inclusive,
      base: lineTotal,
      beforeTaxDiscount: ZERO,
      afterTaxDiscount,
      components,
      lineTax,
      discounts
    }
  }

  const beforeTaxDiscount = applyDiscounts(beforeTax, gross)
  const taxable = gross.sub(beforeTaxDiscount)
  const components: RateComponent[] = sortedRates.map(rate => {
    let exempt = ZERO
    if (rate.exemptionType === 'percentage') {
      exempt = round(taxable.mul(money(rate.exemptionValue)).div(100))
    } else if (rate.exemptionType === 'amount') {
      exempt = round(money(rate.exemptionValue).mul(quantity))
    }
    if (exempt.gt(taxable)) exempt = taxable
    const taxableForRate = taxable.sub(exempt)
    const raw = taxableForRate.mul(money(rate.rate)).div(100)
    return {
      key: rateKey(rate),
      rate,
      raw,
      rounded: round(raw),
      taxable: taxableForRate
    }
  })
  const lineTax = components.reduce((acc, c) => acc.add(c.rounded), ZERO)
  const afterTaxDiscount = applyDiscounts(afterTax, taxable.add(lineTax))

  return {
    item,
    inclusive,
    base: taxable,
    beforeTaxDiscount,
    afterTaxDiscount,
    components,
    lineTax,
    discounts
  }
}
