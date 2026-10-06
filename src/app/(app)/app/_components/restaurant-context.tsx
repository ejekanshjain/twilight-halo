'use client'

import { createContext, useContext } from 'react'

type RestaurantContextType = {
  id: string
  name: string
  currencyCode: string
  timezone: string
  role: string
  appOrigin: string
}

// No default: a component rendered outside the provider is a bug, and the hook
// throws rather than passing off a plausible-looking currency or zone as the
// restaurant's.
const RestaurantContext = createContext<RestaurantContextType | null>(null)

export const RestaurantContextProvider = ({
  children,
  value
}: {
  children: React.ReactNode
  value: RestaurantContextType
}) => {
  return <RestaurantContext value={value}>{children}</RestaurantContext>
}

export const useRestaurantContext = () => {
  const context = useContext(RestaurantContext)

  if (!context) {
    throw new Error(
      'useRestaurantContext must be used within a RestaurantContextProvider'
    )
  }

  return context
}
