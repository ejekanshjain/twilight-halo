import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * Combines multiple class values while handling Tailwind CSS conflicts.
 *
 * @param inputs - Class names, conditionals, or arrays to combine
 * @returns Merged class string with conflicts resolved
 *
 * @example
 * cn('px-2', { 'p-4': true }, ['text-sm', 'text-lg']) // Last class wins in conflicts
 */
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))
