import { describe, expect, test } from 'bun:test'
import { DEFAULT_SERVER_ERROR_MESSAGE } from 'next-safe-action'
import { expectServerError } from '../helpers/action'

describe('expectServerError', () => {
  test('accepts a refusal that mentions the phrase', () => {
    expect(
      expectServerError(
        { serverError: 'You do not have permission to perform this action.' },
        'permission'
      )
    ).toContain('permission')
  })

  test('rejects a crash hidden behind the generic message', () => {
    expect(() =>
      expectServerError(
        { serverError: DEFAULT_SERVER_ERROR_MESSAGE },
        'permission'
      )
    ).toThrow('crashed')
  })

  test('rejects a generic message even when no phrase is given', () => {
    expect(() =>
      expectServerError({ serverError: DEFAULT_SERVER_ERROR_MESSAGE })
    ).toThrow('crashed')
  })

  test('rejects a refusal that does not mention the phrase', () => {
    expect(() =>
      expectServerError({ serverError: 'Your cart is empty.' }, 'permission')
    ).toThrow()
  })
})
