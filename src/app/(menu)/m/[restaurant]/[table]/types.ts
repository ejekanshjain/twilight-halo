import { menuItemsTable } from '~/db/schema'
import type { RestaurantTheme } from '~/lib/theme'

export type MenuData = {
  restaurant: {
    id: string
    name: string
    currencyCode: string
    timezone: string
    enableOrdering: boolean
    enablePayment: boolean
    theme?: RestaurantTheme | null
    logoUrl?: string | null
  }
  table: {
    id: string
    name: string
  }
  guestInfo: {
    name?: string | null
    email?: string | null
    phone?: string | null
  }
  menuItems: {
    id: string
    name: string
    description?: string | null
    imageUrl?: string | null
    items: {
      id: string
      name: string
      description?: string | null
      type: (typeof menuItemsTable.type.enumValues)[number]
      images?:
        | {
            id: string
            url: string
            altText?: string | null
          }[]
        | null
      price: string
      compareAtPrice?: string | null
      isAvailable: boolean
      isFeatured: boolean
      addOnGroups?:
        | {
            id: string
            name: string
            isRequired: boolean
            minSelections: number
            maxSelections?: number | null
            addOns: {
              id: string
              name: string
              price: string
              isAvailable: boolean
            }[]
          }[]
        | null
    }[]
  }[]
}
