/**
 * Higher-order function that returns a comparator for sorting arrays of objects
 * Supports case-insensitive string sorting and ascending/descending order
 *
 * @param order - Sort direction ('ASC' for ascending, 'DESC' for descending)
 * @param key - Optional object key to sort by. If omitted, sorts by value itself
 * @returns Comparator function compatible with Array.sort()
 *
 * @example
 * // Sort array of objects by name ascending
 * users.sort(sortArrayOfObjects('ASC', 'name'))
 *
 * @example
 * // Sort array of numbers descending
 * numbers.sort(sortArrayOfObjects('DESC'))
 */
export const sortArrayOfObjects =
  (order: 'ASC' | 'DESC', key?: string) =>
  (a: Record<string, any>, b: Record<string, any>) => {
    let first = key ? a[key] : a
    let second = key ? b[key] : b
    if (order === 'ASC') {
      if (typeof first === 'string' && typeof second === 'string') {
        first = first.toLowerCase()
        second = second.toLowerCase()
      }
      if (first > second) return 1
      if (first < second) return -1
      return 0
    } else {
      if (typeof first === 'string' && typeof second === 'string') {
        first = first.toLowerCase()
        second = second.toLowerCase()
      }
      if (first < second) return 1
      if (first > second) return -1
      return 0
    }
  }
