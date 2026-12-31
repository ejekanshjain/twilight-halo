/**
 * Dishes that match a search, best match first. Staff add the first result
 * with Enter, so a name that starts with the text comes before a name that
 * contains it, and a category match comes last. Ties keep the menu's order.
 */
export function searchDishes<
  T extends { name: string; categoryName?: string | null }
>(dishes: readonly T[], search: string): T[] {
  const text = search.trim().toLowerCase()
  if (!text) return [...dishes]

  const rank = ({ name, categoryName }: T) => {
    const dish = name.toLowerCase()
    if (dish.startsWith(text)) return 0
    if (dish.split(/[\s-]+/).some(word => word.startsWith(text))) return 1
    if (dish.includes(text)) return 2
    return categoryName?.toLowerCase().includes(text) ? 3 : null
  }

  return dishes
    .flatMap(dish => {
      const score = rank(dish)
      return score === null ? [] : [{ dish, score }]
    })
    .toSorted((a, b) => a.score - b.score)
    .map(({ dish }) => dish)
}
