'use client'

import type { ReactNode } from 'react'
import { toast } from 'sonner'

const DEFAULT_ERROR = 'Something went wrong. Please try again later.'

type ActionResultLike = {
  serverError?: string
  validationErrors?: unknown
}

/**
 * Displays a success toast. `action` adds a button, such as Undo, and
 * `duration` keeps it on screen long enough to use. A toast with the same `id`
 * replaces the last one, so an outdated button does not linger.
 */
export const toastSuccessMessage = (
  message: string,
  options?: {
    id: string
    action?: { label: ReactNode; onClick: () => void }
    duration?: number
  }
) =>
  toast.success(message, {
    richColors: true,
    position: 'top-center',
    ...options
  })

/** Removes a toast that no longer applies, by the `id` it was shown with. */
export const dismissToast = (id: string): void => {
  toast.dismiss(id)
}

/**
 * Displays an informational toast (neutral, non-error feedback). A toast with
 * the same `id` replaces the last one.
 */
export const toastInfoMessage = (message: string, id?: string) =>
  toast.info(message, {
    richColors: true,
    position: 'top-center',
    id,
    // A replaced toast keeps its old button and time unless these clear them.
    action: undefined,
    duration: undefined
  })

/**
 * Displays an error toast. Uses a default message when none is provided.
 */
export const toastErrorMessage = (message?: string) =>
  toast.error(message || DEFAULT_ERROR, {
    richColors: true,
    position: 'top-center'
  })

/**
 * Toast an action failure from `await someAction(...)`.
 * Returns true when a toast was shown so callers can bail.
 *
 * @example
 * const result = await upsertTableAction(values)
 * if (toastIfActionFailed(result)) return
 */
export function toastIfActionFailed(
  result: ActionResultLike | undefined | null
): boolean {
  if (!result) return false
  if (result.serverError) {
    toastErrorMessage(result.serverError)
    return true
  }
  if (result.validationErrors) {
    toastErrorMessage('Please check your input.')
    return true
  }
  return false
}

/**
 * Toast a failure from hooks (`useSafeActionMutation`, `useAction`) or a thrown Error.
 *
 * Accepts:
 * - `SafeActionError` / `Error` (`message`)
 * - `useAction` error bag (`{ serverError, validationErrors }`)
 * - plain string
 *
 * @example
 * onError: error => toastActionError(error, 'Failed to save')
 * onError: ({ error }) => toastActionError(error, 'Failed to save')
 */
export function toastActionError(
  error: unknown,
  fallback = DEFAULT_ERROR
): void {
  if (typeof error === 'string' && error.trim()) {
    toastErrorMessage(error)
    return
  }

  if (error && typeof error === 'object') {
    const bag = error as ActionResultLike & { message?: string }

    if (typeof bag.serverError === 'string' && bag.serverError) {
      toastErrorMessage(bag.serverError)
      return
    }
    if (bag.validationErrors) {
      toastErrorMessage('Please check your input.')
      return
    }
    if (typeof bag.message === 'string' && bag.message.trim()) {
      toastErrorMessage(bag.message)
      return
    }
  }

  toastErrorMessage(fallback)
}
