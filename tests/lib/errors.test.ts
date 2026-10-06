import { describe, expect, test } from 'bun:test'
import {
  AppError,
  AppErrorCode,
  isAppError,
  isForeignKeyViolation,
  isUniqueViolation,
  rethrowUniqueViolation
} from '~/lib/errors'

describe('postgres error codes', () => {
  test('an error whose cause points back at itself is not a match and does not hang', () => {
    const error: { message: string; cause?: unknown } = { message: 'loop' }
    error.cause = error
    expect(isUniqueViolation(error)).toBe(false)
    expect(isForeignKeyViolation(error)).toBe(false)
  })

  test('foreign-key and restrict violations are recognised', () => {
    expect(isForeignKeyViolation({ code: '23503' })).toBe(true)
    expect(isForeignKeyViolation({ code: '23001' })).toBe(true)
    expect(isForeignKeyViolation({ cause: { code: '23503' } })).toBe(true)
  })

  test('isAppError is true only for AppError instances', () => {
    expect(isAppError(new AppError(AppErrorCode.NOT_FOUND, 'Missing.'))).toBe(
      true
    )
    expect(isAppError(new Error('plain'))).toBe(false)
  })

  test('a unique violation becomes a conflict with the caller message', () => {
    try {
      rethrowUniqueViolation(
        { code: '23505' },
        'A table with this slug already exists.'
      )
      throw new Error('expected rethrowUniqueViolation to throw')
    } catch (error) {
      expect(error).toBeInstanceOf(AppError)
      expect((error as AppError).code).toBe(AppErrorCode.CONFLICT)
      expect((error as AppError).message).toBe(
        'A table with this slug already exists.'
      )
    }
  })

  test('any other error is rethrown unchanged', () => {
    const original = new Error('disk full')
    expect(() =>
      rethrowUniqueViolation(original, 'Name already exists.')
    ).toThrow(original)
  })
})
