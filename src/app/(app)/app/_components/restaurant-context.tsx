'use client'

import { createContext, useContext } from 'react'

type RestaurantContextType = {
  id: string
  name: string
  currencyCode: string
  timezone: string
  role: string
}

// Only reachable from a component rendered outside the provider, which is a bug
// in itself. UTC keeps that obvious rather than passing a plausible-looking
// local time off as the restaurant's.
const RestaurantContext = createContext({
  id: '',
  name: '',
  currencyCode: 'INR',
  timezone: 'UTC',
  role: 'member'
})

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
