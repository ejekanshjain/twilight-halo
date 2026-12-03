import type { ChargeType } from '~/lib/charges-domain'
import type { GuestDetailsSettings } from '~/lib/guest-details'
import type { MenuItemType } from '~/lib/menu-item-type'
import type { RestaurantTheme } from '~/lib/theme'

export type MenuData = {
  restaurant: {
    id: string
    name: string
    currencyCode: string
    timezone: string
    enableOrdering: boolean
    enablePayment: boolean
    /** Which contact details the checkout asks for. */
    guestDetails: GuestDetailsSettings
    theme?: RestaurantTheme | null
    logoUrl?: string | null
    /** Charges every guest order carries, shown before the guest orders. */
    charges: {
      name: string
      type: ChargeType
      value: string
      /** Taxed on top of its own amount, rather than tax included. */
      plusTax: boolean
    }[]
  }
  table: {
    code: string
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
      type: MenuItemType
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
