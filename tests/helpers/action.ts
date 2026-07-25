import { expect } from 'bun:test'

/** Assert next-safe-action results in tests. */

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

/** Action failed without a client-visible error (returns null/undefined data). */
export function expectNoData(result: ActionResult | undefined) {
  expect(result?.data ?? null).toBeNull()
}
