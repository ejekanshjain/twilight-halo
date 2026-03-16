'use client'

import { toast } from 'sonner'

/**
 * Displays a success toast notification to the user
 * Uses Sonner toast library with rich colors and centered positioning
 *
 * @param message - Success message to display to the user
 *
 * @example
 * toastSuccessMessage('Item added to cart successfully!')
 */
export const toastSuccessMessage = (message: string) =>
  toast.success(message, {
    richColors: true,
    position: 'top-center'
  })

/**
 * Displays an error toast notification to the user
 * Uses Sonner toast library with rich colors and centered positioning
 * Shows a default error message if none is provided
 *
 * @param message - Error message to display. If not provided, shows default error message
 *
 * @example
 * toastErrorMessage('Failed to add item to cart')
 * toastErrorMessage() // Uses default error message
 */
export const toastErrorMessage = (message?: string) =>
  toast.error(message || 'Something went wrong. Please try again later.', {
    richColors: true,
    position: 'top-center'
  })
