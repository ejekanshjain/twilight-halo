import Decimal from 'decimal.js'
import { AppError, AppErrorCode } from './errors'
import { formatCurrency } from './format-currency'

/**
 * Configure Decimal.js for high-precision financial calculations.
 * 28 digits precision, round half up (standard rounding for currency).
 */
Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP })

/**
 * Discount type enumeration
 * - percentage: Discount as percentage of amount (e.g., 10%)
 * - flat: Discount as fixed amount (e.g., $5)
 */
export enum Calc_DiscountType {
  percentage = 'percentage',
  flat = 'flat'
}

/**
 * Discount application timing enumeration
 * - before_tax: Apply discount before calculating tax (reduces taxable amount)
 * - after_tax: Apply discount after calculating tax (does not affect tax)
 */
export enum Calc_DiscountApply {
  before_tax = 'before_tax',
  after_tax = 'after_tax'
}

/**
 * Tax calculation type enumeration
 * - inclusive: Tax is included in the price (e.g., €100 includes VAT)
 * - exclusive: Tax is added to the price (e.g., $100 + tax)
 */
export enum Calc_TaxCalculationType {
  inclusive = 'inclusive',
  exclusive = 'exclusive'
}

/**
 * Tax exemption type enumeration
 * - none: No exemption, full amount is taxable
 * - percentage: Exempt a percentage of the amount from tax
 * - amount: Exempt a fixed amount from tax
 */
export enum Calc_TaxExemptionType {
  none = 'none',
  percentage = 'percentage',
  amount = 'amount'
}

/**
 * Tax rate configuration type
 * Used to define individual tax rates (e.g., CGST, SGST, VAT)
 */
export type Calc_TaxRate = {
  sortOrder: number
  name: string
  rate: string
  exemptionType: Calc_TaxExemptionType
  exemptionValue: string
}

/**
 * Discount configuration type
 * Used to define discounts that can be applied before or after tax
 */
export type Calc_Discount = {
  sortOrder: number
  name: string
  type: Calc_DiscountType
  value: string
  apply: Calc_DiscountApply
}

/**
 * Transaction line item type (input to calculate function)
 * Represents a product/service in a cart or order with pricing and tax details
 */
export type Calc_TransactionItem = {
  id: string
  price: string
  quantity: number
  discounts: Calc_Discount[]
  taxCalculationType: Calc_TaxCalculationType
  taxRates: Calc_TaxRate[]
}

/**
 * Transaction line item with calculated totals (output from calculate function)
 * Extends TransactionItem with all computed values (subtotals, taxes, discounts)
 * Includes both raw string values and formatted currency strings
 */
export type Calc_TransactionItemWithTotal = Calc_TransactionItem & {
  subtotal: string
  totalDiscount: string
  taxRate: string
  totalTax: string
  total: string

  subtotalFormatted: string
  totalDiscountFormatted: string
  taxRateFormatted: string
  totalTaxFormatted: string
  totalFormatted: string
}

/**
 * Tax breakdown record type
 * Aggregates tax amounts by tax name across all line items
 * Used to show tax breakdown in invoice (e.g., CGST: $10, SGST: $10)
 */
export type Calc_TaxBreakdownRecord = Record<
  string,
  {
    name: string
    rate: string
    amount: Decimal
    taxable: Decimal
    nonTaxable: Decimal
  }
>

/**
 * Converts a value to a Decimal.js instance with validation
 * Throws error if value is not a valid number
 *
 * @param value - Number, string, or Decimal to convert
 * @returns Decimal.js instance
 * @throws Error if value is NaN
 */
export function toDecimal(value: string | number | Decimal) {
  const d = new Decimal(value)

  if (d.isNaN()) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      `Invalid decimal value: ${value}`
    )
  }

  return d
}

/**
 * Accumulates tax amounts into the tax breakdown record
 * Groups taxes by name and sums amounts across line items
 *
 * @param taxBreakdown - Record to accumulate tax amounts into
 * @param tax - Tax rate being applied
 * @param details - Calculated tax component and taxable amounts
 */
function handleTaxBreakdown(
  taxBreakdown: Calc_TaxBreakdownRecord,
  tax: Calc_TaxRate,
  details: {
    taxComponent: Decimal
    taxable: Decimal
    nonTaxable: Decimal
  }
) {
  if (!taxBreakdown[tax.name]) {
    taxBreakdown[tax.name] = {
      name: tax.name,
      rate: tax.rate,
      amount: toDecimal(0),
      taxable: toDecimal(0),
      nonTaxable: toDecimal(0)
    }
  }
  taxBreakdown[tax.name]!.amount = taxBreakdown[tax.name]!.amount.add(
    details.taxComponent
  )
  taxBreakdown[tax.name]!.taxable = taxBreakdown[tax.name]!.taxable.add(
    details.taxable
  )
  taxBreakdown[tax.name]!.nonTaxable = taxBreakdown[tax.name]!.nonTaxable.add(
    details.nonTaxable
  )
}

/**
 * Accumulates discount amounts into the discount breakdown record
 * Groups discounts by name and sums amounts across line items
 *
 * @param discountBreakdown - Record to accumulate discount amounts into
 * @param discount - Discount being applied
 * @param discountAmount - Calculated discount amount
 */
function handleDiscountBreakdown(
  discountBreakdown: Record<string, { name: string; amount: Decimal }>,
  discount: Calc_Discount,
  discountAmount: Decimal
) {
  if (!discountBreakdown[discount.name]) {
    discountBreakdown[discount.name] = {
      name: discount.name,
      amount: toDecimal(0)
    }
  }
  discountBreakdown[discount.name]!.amount =
    discountBreakdown[discount.name]!.amount.add(discountAmount)
}

/**
 * Splits discounts into before-tax and after-tax groups
 * Necessary because they're applied at different stages of calculation
 *
 * @param discounts - Array of all discounts to split
 * @returns Object with beforeTaxDiscounts and afterTaxDiscounts arrays
 */
function splitDiscounts(discounts: Calc_Discount[]) {
  const beforeTaxDiscounts: Calc_Discount[] = []
  const afterTaxDiscounts: Calc_Discount[] = []

  discounts.forEach(discount => {
    if (discount.apply === Calc_DiscountApply.before_tax) {
      beforeTaxDiscounts.push(discount)
    } else if (discount.apply === Calc_DiscountApply.after_tax) {
      afterTaxDiscounts.push(discount)
    }
  })

  return { beforeTaxDiscounts, afterTaxDiscounts }
}

/**
 * Calculates total discount amount from multiple discounts
 * Applies discounts in sortOrder, respecting discount type (percentage vs flat)
 * Updates discount breakdown for reporting
 *
 * @param discounts - Array of discounts to apply
 * @param baseAmount - Amount to calculate discount on
 * @param discountBreakdown - Record to accumulate discount amounts
 * @returns Total discount amount as Decimal
 */
function calculateDiscount(
  discounts: Calc_Discount[],
  baseAmount: Decimal,
  discountBreakdown: Record<
    string,
    {
      name: string
      amount: Decimal
    }
  >
) {
  let totalDiscount = toDecimal(0)

  discounts
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .forEach(discount => {
      const value = toDecimal(discount.value)

      const discountAmount =
        discount.type === Calc_DiscountType.percentage
          ? baseAmount.mul(value.div(100))
          : value

      totalDiscount = totalDiscount.add(discountAmount)

      handleDiscountBreakdown(discountBreakdown, discount, discountAmount)
    })

  return totalDiscount
}

/**
 * Sums all tax rates for a transaction item
 * Used to calculate combined tax percentage
 *
 * @param taxRates - Array of tax rates to sum
 * @returns Combined tax rate as decimal (e.g., 0.18 for 18%)
 */
function sumTaxRates(taxRates: Calc_TaxRate[]) {
  return taxRates.reduce((acc, tax) => {
    return acc.add(toDecimal(tax.rate).div(100))
  }, toDecimal(0))
}

/**
 * Handles tax breakdown for inclusive tax calculation
 * In inclusive mode, tax is extracted from the total amount
 *
 * @param taxRates - Array of tax rates to apply
 * @param amount - Amount to calculate tax on (already includes tax)
 * @param taxBreakdown - Record to accumulate tax amounts
 */
function handleTaxBreakdownInclusive(
  taxRates: Calc_TaxRate[],
  amount: Decimal,
  taxBreakdown: Calc_TaxBreakdownRecord
) {
  taxRates.forEach(taxRate => {
    const rate = toDecimal(taxRate.rate).div(100)
    const taxComponent = amount.mul(rate)
    handleTaxBreakdown(taxBreakdown, taxRate, {
      taxComponent,
      taxable: amount,
      nonTaxable: toDecimal(0)
    })
  })
}

/**
 * Calculates tax for a single tax rate with exemptions
 * Handles percentage and amount-based exemptions
 *
 * @param amount - Base amount to calculate tax on
 * @param taxRate - Tax rate configuration with exemption details
 * @param quantity - Item quantity (for per-unit exemptions)
 * @returns Object with taxComponent, taxable amount, and non-taxable amount
 */
function calculateTaxComponent(
  amount: Decimal,
  taxRate: Calc_TaxRate,
  quantity: Decimal
) {
  let taxable = toDecimal(amount)

  let exempted = toDecimal(0)

  if (taxRate.exemptionType === Calc_TaxExemptionType.percentage) {
    const exemptionValue = toDecimal(taxRate.exemptionValue)
    if (exemptionValue.gt(0)) {
      exempted = amount.mul(exemptionValue.div(100))
      taxable = amount.sub(exempted)
    }
  } else if (taxRate.exemptionType === Calc_TaxExemptionType.amount) {
    const exemptionValue = toDecimal(taxRate.exemptionValue)
    if (exemptionValue.gt(0)) {
      exempted = exemptionValue.mul(quantity)
      taxable = amount.sub(exempted)
    }
  }

  const taxComponent = taxable.mul(toDecimal(taxRate.rate).div(100))

  return {
    taxComponent,
    taxable,
    nonTaxable: exempted
  }
}

/**
 * Formats a Decimal value as currency string
 * Supports USD and INR with locale-specific formatting
 *
 * @param value - Decimal value to format
 * @param currencyCode - Currency code (USD or INR)
 * @param precision - Decimal places to show (default 2)
 * @returns Formatted currency string
 */
function formatCurrencyInner(
  value: Decimal,
  currencyCode = 'USD',
  precision = 2
) {
  const valueNum = value.toDecimalPlaces(precision).toNumber()

  return formatCurrency(currencyCode, valueNum, precision)
}

/**
 * Main calculation engine for transaction totals
 * Handles complex pricing with discounts, taxes
 *
 * Supports:
 * - Inclusive and exclusive tax calculation
 * - Before-tax and after-tax discounts
 * - Tax exemptions (percentage and amount-based)
 * - GST rules (intrastate/interstate)
 * - Multiple line items with aggregated totals
 *
 * Algorithm:
 * 1. For each item, calculate base amount (price * quantity)
 * 2. Apply before-tax discounts (exclusive mode only)
 * 3. Calculate tax on subtotal (with exemptions)
 * 4. Apply after-tax discounts
 * 5. Aggregate all items into overall totals
 * 6. Generate tax and discount breakdowns
 *
 * @param items - Array of transaction items to calculate
 * @param currency - Currency code for formatting (USD or INR)
 * @param precision - Decimal places for formatted values
 * @returns Object with calculated line items, overall totals, and breakdowns
 */
export function calculate<T1>(
  items: (T1 & Calc_TransactionItem)[],
  currency = 'USD',
  precision = 2
) {
  const overall = {
    item: {
      subtotal: toDecimal(0),
      totalDiscount: toDecimal(0),
      totalTax: toDecimal(0)
    },
    total: toDecimal(0)
  }

  const taxBreakdown: Calc_TaxBreakdownRecord = {}
  const discountBreakdown: Record<
    string,
    {
      name: string
      amount: Decimal
    }
  > = {}

  const itemsWithTotal: (T1 & Calc_TransactionItemWithTotal)[] = items.map(
    item => {
      const unitPrice = toDecimal(item.price)
      const quantity = toDecimal(item.quantity)

      const baseAmount = unitPrice.mul(quantity)

      const { beforeTaxDiscounts, afterTaxDiscounts } = splitDiscounts(
        item.discounts
      )

      let subtotal = toDecimal(0)
      let totalDiscount = toDecimal(0)
      const taxRatesSum = sumTaxRates(item.taxRates)
      let calculatedTax = toDecimal(0)

      let finalTotal = toDecimal(0)

      if (item.taxCalculationType === Calc_TaxCalculationType.inclusive) {
        if (beforeTaxDiscounts.length)
          console.warn(
            `before_tax discounts are ignored for inclusive tax mode (item: ${item.id})`
          )

        if (
          item.taxRates.some(
            tax =>
              tax.exemptionType !== Calc_TaxExemptionType.none &&
              tax.exemptionValue
          )
        )
          console.warn(
            `Tax exemptions are not supported in inclusive tax mode (item: ${item.id})`
          )

        const discountAmount = calculateDiscount(
          afterTaxDiscounts,
          baseAmount,
          discountBreakdown
        )

        finalTotal = baseAmount.sub(discountAmount)

        subtotal = finalTotal.div(toDecimal(1).add(taxRatesSum))

        calculatedTax = finalTotal.sub(subtotal)

        totalDiscount = discountAmount

        handleTaxBreakdownInclusive(item.taxRates, subtotal, taxBreakdown)
      } else if (
        item.taxCalculationType === Calc_TaxCalculationType.exclusive
      ) {
        const discountBeforeTax = calculateDiscount(
          beforeTaxDiscounts,
          baseAmount,
          discountBreakdown
        )

        subtotal = baseAmount.sub(discountBeforeTax)

        item.taxRates
          .slice()
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .forEach(taxRate => {
            const taxComponents = calculateTaxComponent(
              subtotal,
              taxRate,
              quantity
            )

            calculatedTax = calculatedTax.add(taxComponents.taxComponent)

            handleTaxBreakdown(taxBreakdown, taxRate, taxComponents)
          })

        const total = subtotal.add(calculatedTax)

        const afterDiscountAmount = calculateDiscount(
          afterTaxDiscounts,
          total,
          discountBreakdown
        )

        totalDiscount = discountBeforeTax.add(afterDiscountAmount)
        finalTotal = total.sub(afterDiscountAmount)
      }

      overall.item.subtotal = overall.item.subtotal.add(subtotal)
      overall.item.totalDiscount = overall.item.totalDiscount.add(totalDiscount)
      overall.item.totalTax = overall.item.totalTax.add(calculatedTax)

      overall.total = overall.total.add(finalTotal)

      return {
        ...item,
        subtotal: subtotal.toString(),
        totalDiscount: totalDiscount.toString(),
        taxRate: taxRatesSum.toString(),
        totalTax: calculatedTax.toString(),
        total: finalTotal.toString(),

        subtotalFormatted: formatCurrencyInner(subtotal, currency),
        totalDiscountFormatted: formatCurrencyInner(totalDiscount, currency),
        taxRateFormatted: taxRatesSum.toFixed(precision),
        totalTaxFormatted: formatCurrencyInner(calculatedTax, currency),
        totalFormatted: formatCurrencyInner(finalTotal, currency)
      }
    }
  )

  return {
    overall: {
      item: {
        subtotal: overall.item.subtotal.toString(),
        totalDiscount: overall.item.totalDiscount.toString(),
        totalTax: overall.item.totalTax.toString(),
        subtotalFormatted: formatCurrencyInner(overall.item.subtotal, currency),
        totalDiscountFormatted: formatCurrencyInner(
          overall.item.totalDiscount,
          currency
        ),
        totalTaxFormatted: formatCurrencyInner(overall.item.totalTax, currency)
      },

      total: overall.total.toString(),
      totalFormatted: formatCurrencyInner(overall.total, currency),

      taxBreakdown: Object.values(taxBreakdown).map(tax => ({
        name: tax.name,
        rate: tax.rate,

        amount: tax.amount.toString(),
        taxable: tax.taxable.toString(),
        nonTaxable: tax.nonTaxable.toString(),

        amountFormatted: formatCurrencyInner(tax.amount, currency),
        taxableFormatted: formatCurrencyInner(tax.taxable, currency),
        nonTaxableFormatted: formatCurrencyInner(tax.nonTaxable, currency)
      })),

      discountBreakdown: Object.values(discountBreakdown).map(discount => ({
        name: discount.name,
        amount: discount.amount.toString(),
        amountFormatted: formatCurrencyInner(discount.amount, currency)
      }))
    },
    itemsWithTotal
  }
}
