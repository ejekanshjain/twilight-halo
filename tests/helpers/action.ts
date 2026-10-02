import { expect } from 'bun:test'
import { DEFAULT_SERVER_ERROR_MESSAGE } from 'next-safe-action'
import { moneyString } from '~/lib/money'

type ActionResult = {
  data?: unknown
  serverError?: string
  validationErrors?: unknown
}

export function expectData<T>(
  result: ActionResult | undefined
): asserts result is { data: T } {
  if (!result) throw new Error('Expected action result, got undefined')
  if (result.serverError) {
    throw new Error(`Expected success, got serverError: ${result.serverError}`)
  }
  if (result.validationErrors) {
    throw new Error(
      `Expected success, got validationErrors: ${JSON.stringify(result.validationErrors)}`
    )
  }
  if (result.data === undefined) {
    throw new Error('Expected action data, got undefined')
  }
}

/** Action returned null/undefined data (some actions swallow errors). */
export function expectNoData(result: ActionResult | undefined) {
  expect(result?.data ?? null).toBeNull()
}

/** Action was rejected by its input schema, before any handler ran. */
export function expectValidationError(result: ActionResult | undefined) {
  if (!result?.validationErrors) {
    throw new Error(
      `Expected validationErrors, got: ${JSON.stringify(result ?? null)}`
    )
  }
  return result.validationErrors
}

const MASKED = DEFAULT_SERVER_ERROR_MESSAGE.toLowerCase()

/**
 * Assert the action failed.
 *
 * Pass a phrase or pattern when the refusal text matters. The generic
 * mask fails this check, because that mask means the action crashed.
 */
export function expectServerError(
  result: ActionResult | undefined,
  messageIncludes?: string | RegExp
) {
  if (!result?.serverError) {
    throw new Error(
      `Expected serverError, got: ${JSON.stringify(result ?? null)}`
    )
  }
  if (result.serverError.toLowerCase() === MASKED) {
    const expected =
      messageIncludes === undefined
        ? 'The server returned its generic error.'
        : `Expected a refusal mentioning ${expectedLabel(messageIncludes)}.`
    throw new Error(
      `${expected} The action crashed, so this check does not pass.`
    )
  }
  if (typeof messageIncludes === 'string') {
    expect(result.serverError.toLowerCase()).toContain(
      messageIncludes.toLowerCase()
    )
  } else if (messageIncludes) {
    expect(result.serverError).toMatch(messageIncludes)
  }
  return result.serverError
}

function expectedLabel(messageIncludes: string | RegExp) {
  return typeof messageIncludes === 'string'
    ? `"${messageIncludes}"`
    : String(messageIncludes)
}

/**
 * Compare a money value to an expected string at the currency scale.
 * Postgres pads `numeric(18,4)` reads to four decimals (`'10.8100'`), so the
 * actual value is normalised first; the expected string must already be at
 * scale, which keeps every assertion explicit about digits.
 */
export function expectMoney(
  actual: string | number | null | undefined,
  expected: string,
  digits: number
) {
  if (actual === null || actual === undefined) {
    throw new Error(`Expected money ${expected}, got ${String(actual)}`)
  }
  expect(moneyString(actual, digits)).toBe(expected)
}
