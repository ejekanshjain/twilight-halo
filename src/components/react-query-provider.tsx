/**
 * @fileoverview React Query Provider Component
 *
 * Wraps the application with TanStack Query's QueryClientProvider.
 * Enables data fetching, caching, and server state management.
 *
 * **Features Enabled:**
 * - Automatic background refetching
 * - Request deduplication
 * - Cache management
 * - Optimistic updates
 * - useSafeActionQuery/useSafeActionMutation hooks
 *
 * @module components/react-query-provider
 * @see https://tanstack.com/query/latest
 */

'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { FC, ReactNode } from 'react'

/**
 * React Query Provider Component
 *
 * Creates a QueryClient instance and wraps children with provider.
 * Should be placed near the root of the component tree.
 *
 * **Note:** Creates a new QueryClient on each render.
 * For production, consider using useState or useMemo to persist client.
 *
 * @param {Object} props - Provider props
 * @param {ReactNode} [props.children] - Child components
 * @returns {JSX.Element} QueryClientProvider wrapping children
 */
export const ReactQueryProvider: FC<{
  children?: ReactNode
}> = ({ children }) => {
  // Create new QueryClient for this provider instance
  const client = new QueryClient({})

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
