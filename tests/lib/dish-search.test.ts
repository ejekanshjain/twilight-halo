import { describe, expect, test } from 'bun:test'
import { searchDishes } from '~/lib/dish-search'

const dish = (name: string, categoryName: string | null = null) => ({
  name,
  categoryName
})
const names = (dishes: { name: string }[]) => dishes.map(d => d.name)

describe('searchDishes', () => {
  const menu = [
    dish('Veg Biryani', 'Rice'),
    dish('Licorice Tea', 'Drinks'),
    dish('Jeera Rice', 'Rice'),
    dish('Rice Kheer', 'Desserts'),
    dish('Dal Makhani', 'Mains')
  ]

  test('puts the dish you typed above category matches', () => {
    expect(names(searchDishes(menu, 'rice'))).toEqual([
      'Rice Kheer',
      'Jeera Rice',
      'Licorice Tea',
      'Veg Biryani'
    ])
  })

  test('ignores case and spaces around the text', () => {
    expect(names(searchDishes(menu, '  DAL '))).toEqual(['Dal Makhani'])
  })

  test('keeps the whole menu in order with no text', () => {
    expect(searchDishes(menu, ' ')).toEqual(menu)
  })
})
