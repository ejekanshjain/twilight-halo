import { currencyDigits } from './currency'
import { AppError, AppErrorCode } from './errors'
import { money, moneyString, roundMoney } from './money'

/**
 * Bring model-extracted prices to the restaurant currency's scale.
 *
 * The menu digitiser returns numbers because that is what the model emits.
 * Each one is rounded once here, half up, and returned as decimal text so the
 * review form and `menuItemSchema` handle it like any other price.
 */
export function normalizeImportedPrices<
  T extends { name: string; price: number }
>(
  items: readonly T[],
  currencyCode: string
): (Omit<T, 'price'> & { price: string })[] {
  const digits = currencyDigits(currencyCode)
  return items.map(item => {
    if (!Number.isFinite(item.price) || item.price < 0) {
      throw new AppError(
        AppErrorCode.BAD_REQUEST,
        `The extracted price for "${item.name}" is not usable. Enter it by hand.`
      )
    }
    return {
      ...item,
      price: moneyString(roundMoney(money(item.price), digits), digits)
    }
  })
}
