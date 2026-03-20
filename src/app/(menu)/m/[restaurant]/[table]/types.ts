import { menuItemsTable } from '~/db/schema'

/**
 * Complete menu data structure for QR code menu pages.
 *
 * Contains restaurant configuration, table info, and the full menu
 * hierarchy with items, pricing, images, and add-on groups.
 */
export type MenuData = {
  restaurant: {
    id: string
    name: string
    currencyCode: string
    enableOrdering: boolean
    enablePayment: boolean
  }
  table: {
    id: string
    name: string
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
