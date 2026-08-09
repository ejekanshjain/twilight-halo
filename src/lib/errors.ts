/**
 * Expected, user-safe action failures.
 *
 * Throw these for domain and authorization failures. The safe-action
 * `handleServerError` returns {@link AppError.message} to the client and
 * records the code on the active span. Unexpected errors stay masked.
 *
 * Do not put stack traces, SQL, or internal IDs in `message`.
 */
export const AppErrorCode = {
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  QUOTA_EXCEEDED: 'QUOTA_EXCEEDED',
  FEATURE_NOT_INCLUDED: 'FEATURE_NOT_INCLUDED',
  BAD_REQUEST: 'BAD_REQUEST',
  INTERNAL: 'INTERNAL'
} as const

export type AppErrorCode = (typeof AppErrorCode)[keyof typeof AppErrorCode]

export class AppError extends Error {
  readonly code: AppErrorCode
  readonly meta?: Record<string, unknown>

  constructor(
    code: AppErrorCode,
    message: string,
    meta?: Record<string, unknown>
  ) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.meta = meta
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError
}

export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === '23505'
  )
}

export function rethrowUniqueViolation(error: unknown, message: string): never {
  if (isUniqueViolation(error)) {
    throw new AppError(AppErrorCode.CONFLICT, message)
  }
  throw error
}
