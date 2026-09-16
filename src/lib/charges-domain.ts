import { formatCurrency } from './format-currency'
import { money } from './money'

/**
 * Client-safe domain values for order charges.
 *
 * No DB/drizzle imports. Keep in sync with `chargeTypeEnum` and
 * `discountApplyEnum` in `~/db/enums`.
 */

/** Keep in sync with `chargeTypeEnum`. */
export const CHARGE_TYPES = ['percentage', 'flat'] as const

export type ChargeType = (typeof CHARGE_TYPES)[number]

export const CHARGE_TYPE_LABELS: Record<ChargeType, string> = {
  percentage: 'Percentage',
  flat: 'Flat amount'
}

/**
 * What a percentage charge is taken on. Shares `discountApplyEnum`, whose two
 * values already mean before and after the items are taxed.
 */
export const CHARGE_APPLIES = ['before_tax', 'after_tax'] as const

export type ChargeApply = (typeof CHARGE_APPLIES)[number]

export const CHARGE_APPLY_LABELS: Record<ChargeApply, string> = {
  before_tax: 'Items before tax',
  after_tax: 'Items after tax'
}

type ChargeLabelInput = { name: string; type: ChargeType; value: string }

/**
 * How a charge reads on an order or invoice: `Service charge 10%` for a
 * percentage, the bare name for a flat amount, whose figure sits beside it.
 */
export function chargeLabel(charge: ChargeLabelInput) {
  return charge.type === 'percentage'
    ? `${charge.name} ${money(charge.value).toString()}%`
    : charge.name
}

/** The charge's value on its own, such as `10%` or `₹20.00`. */
export function chargeValueLabel(
  charge: Pick<ChargeLabelInput, 'type' | 'value'>,
  currencyCode: string
) {
  return charge.type === 'percentage'
    ? `${money(charge.value).toString()}%`
    : formatCurrency(currencyCode, charge.value)
}

/**
 * The sentence a guest reads before ordering, such as `Every order includes
 * Service charge (10% plus tax) and Packaging fee (₹20.00).` Null with no
 * charges.
 */
export function chargeNotice(
  charges: readonly (ChargeLabelInput & { plusTax: boolean })[],
  currencyCode: string
) {
  if (!charges.length) return null
  const parts = charges.map(
    charge =>
      `${charge.name} (${chargeValueLabel(charge, currencyCode)}${
        charge.plusTax ? ' plus tax' : ''
      })`
  )
  const list = new Intl.ListFormat('en', { type: 'conjunction' }).format(parts)
  return `Every order includes ${list}.`
}

/**
 * What a new percentage charge is taken on by default.
 *
 * A restaurant whose default tax class is included in price prints menu prices
 * with tax inside them, so a 10% charge should be 10% of those prices: items
 * after tax. Taking it before tax would come out below what the owner expects.
 */
export function defaultChargeApply(
  taxClasses: readonly {
    isDefault: boolean
    isActive: boolean
    includedInPrice: boolean
  }[]
): ChargeApply {
  const defaultClass = taxClasses.find(
    taxClass => taxClass.isDefault && taxClass.isActive
  )
  return defaultClass?.includedInPrice ? 'after_tax' : 'before_tax'
}
