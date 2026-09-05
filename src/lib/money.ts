import Decimal from 'decimal.js'
import { MAX_MONEY_AMOUNT } from './constants'
import { AppError, AppErrorCode } from './errors'

/**
 * Exact money arithmetic on a private `Decimal` clone.
 *
 * Every function takes the currency's minor-unit `digits` explicitly; nothing
 * here defaults to two decimals. Values that reach the database go through
 * `moneyString`, which refuses anything below the scale, so a rounding step
 * that was skipped fails loudly instead of persisting noise.
 *
 * The clone keeps the stock `decimal.js` configuration untouched for other
 * importers and for the client bundle.
 */
const MoneyDecimal = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP
})

export type MoneyInput = string | number | Decimal

export const ROUNDING_MODES = ['half_up', 'down', 'up'] as const
export type RoundingMode = (typeof ROUNDING_MODES)[number]

const DECIMAL_ROUNDING: Record<RoundingMode, Decimal.Rounding> = {
  half_up: Decimal.ROUND_HALF_UP,
  down: Decimal.ROUND_DOWN,
  up: Decimal.ROUND_UP
}

/** Parse any supported input into a finite Decimal. Throws `AppError` otherwise. */
export function money(value: MoneyInput): Decimal {
  let parsed: Decimal
  try {
    parsed = new MoneyDecimal(value as Decimal.Value)
  } catch {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      `"${String(value)}" is not a valid amount.`
    )
  }
  if (!parsed.isFinite()) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      `"${String(value)}" is not a valid amount.`
    )
  }
  return parsed
}

/** Round to `digits` decimals with the given mode. Half up on decimal digits, never binary. */
export function roundMoney(
  value: MoneyInput,
  digits: number,
  mode: RoundingMode = 'half_up'
): Decimal {
  return money(value).toDecimalPlaces(digits, DECIMAL_ROUNDING[mode])
}

/** True when the value has at most `digits` decimals. Trailing zeros do not count. */
export function isAtScale(value: MoneyInput, digits: number): boolean {
  return money(value).decimalPlaces() <= digits
}

/**
 * Fixed-notation string with exactly `digits` decimals, for persistence and
 * for normalising database reads such as `10.8100`. Throws when the value
 * carries more decimals than the scale: round it first, on purpose.
 */
export function moneyString(value: MoneyInput, digits: number): string {
  const parsed = money(value)
  if (parsed.decimalPlaces() > digits) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      `Amount ${parsed.toString()} has more than ${digits} decimal places.`
    )
  }
  return (parsed.isZero() ? new MoneyDecimal(0) : parsed).toFixed(digits)
}

/** Compare after rounding both sides to the scale. Returns -1, 0, or 1. */
export function compareMoney(
  a: MoneyInput,
  b: MoneyInput,
  digits: number
): -1 | 0 | 1 {
  return roundMoney(a, digits).cmp(roundMoney(b, digits)) as -1 | 0 | 1
}

export function moneyEq(a: MoneyInput, b: MoneyInput, digits: number) {
  return compareMoney(a, b, digits) === 0
}

export function moneyGt(a: MoneyInput, b: MoneyInput, digits: number) {
  return compareMoney(a, b, digits) > 0
}

export function moneyGte(a: MoneyInput, b: MoneyInput, digits: number) {
  return compareMoney(a, b, digits) >= 0
}

export function moneyLt(a: MoneyInput, b: MoneyInput, digits: number) {
  return compareMoney(a, b, digits) < 0
}

/** Exact sum of values that are already at the scale. Throws when one is not. */
export function sumMoney(
  values: readonly MoneyInput[],
  digits: number
): Decimal {
  let total = new MoneyDecimal(0)
  for (const value of values) {
    const parsed = money(value)
    if (parsed.decimalPlaces() > digits) {
      throw new AppError(
        AppErrorCode.BAD_REQUEST,
        `Amount ${parsed.toString()} has more than ${digits} decimal places.`
      )
    }
    total = total.add(parsed)
  }
  return total
}

/** Guard for sums: single inputs are bounded by Zod, totals are bounded here. */
export function assertMoneyBound(value: MoneyInput, label: string): void {
  if (money(value).gt(MAX_MONEY_AMOUNT)) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      `${label} exceeds the maximum supported amount. Split it into smaller invoices.`
    )
  }
}
