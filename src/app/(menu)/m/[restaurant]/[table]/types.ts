export type MenuData = {
  restaurant: {
    id: string
    name: string
    currencyCode: string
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
    sortOrder: number
    items: {
      id: string
      name: string
      description?: string | null
      type: 'veg' | 'non_veg' | 'egg' | 'vegan'
      price: string
      compareAtPrice?: string | null
      isAvailable: boolean
      isFeatured: boolean
    }[]
  }[]
}
