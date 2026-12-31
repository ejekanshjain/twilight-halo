import { describe, expect, test } from 'bun:test'
import { getAppNavigation } from '~/lib/app-navigation'
import {
  findTableByNumber,
  isUndoPress,
  shortcutKey,
  verticalNeighbor
} from '~/lib/shortcuts'

describe('shortcutKey', () => {
  test('ignores Caps Lock', () => {
    expect(shortcutKey({ key: 'N', code: 'KeyN', shiftKey: false })).toBe('n')
  })

  test('follows the letter on Latin layouts, not its position', () => {
    // AZERTY types "a" with the key QWERTY calls Q.
    expect(shortcutKey({ key: 'a', code: 'KeyQ', shiftKey: false })).toBe('a')
  })

  test('uses the position when the layout types another script', () => {
    expect(shortcutKey({ key: 'ह', code: 'KeyU', shiftKey: false })).toBe('u')
    expect(shortcutKey({ key: '१', code: 'Digit1', shiftKey: false })).toBe('1')
  })

  test('reads digits from the number row of a French layout', () => {
    expect(shortcutKey({ key: '&', code: 'Digit1', shiftKey: false })).toBe('1')
    expect(shortcutKey({ key: 'é', code: 'Digit2', shiftKey: false })).toBe('2')
  })

  test('keeps a symbol typed with Shift on the number row', () => {
    // A German layout types "/" with Shift 7.
    expect(shortcutKey({ key: '/', code: 'Digit7', shiftKey: true })).toBe('/')
  })
})

describe('isUndoPress', () => {
  const press = (held: Partial<KeyboardEvent>, key = 'z') => ({
    key,
    code: 'KeyZ',
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    ...held
  })

  test('accepts Cmd Z and Ctrl Z, on other scripts too', () => {
    expect(isUndoPress(press({ metaKey: true }))).toBe(true)
    expect(isUndoPress(press({ ctrlKey: true }))).toBe(true)
    expect(isUndoPress(press({ ctrlKey: true }, 'я'))).toBe(true)
  })

  test('leaves redo and plain Z alone', () => {
    expect(isUndoPress(press({ metaKey: true, shiftKey: true }))).toBe(false)
    expect(isUndoPress(press({}))).toBe(false)
  })
})

describe('verticalNeighbor', () => {
  const box = (column: number, top: number) => ({
    left: column * 100,
    top,
    width: 90
  })
  // Three columns: a full row, a section with one card, then two cards.
  const boxes = [
    box(0, 0),
    box(1, 0),
    box(2, 0),
    box(0, 200),
    box(0, 400),
    box(1, 400)
  ]

  test('never skips a row, even when it is shorter', () => {
    expect(verticalNeighbor(boxes, 2, 'down')).toBe(3)
  })

  test('picks the closest column in the next row', () => {
    expect(verticalNeighbor(boxes, 5, 'up')).toBe(3)
    expect(
      verticalNeighbor([box(0, 0), box(1, 0), box(1, 200)], 1, 'down')
    ).toBe(2)
    expect(verticalNeighbor([box(0, 0), box(1, 0), box(1, 200)], 2, 'up')).toBe(
      1
    )
  })

  test('stays put at the edges', () => {
    expect(verticalNeighbor(boxes, 1, 'up')).toBe(1)
    expect(verticalNeighbor(boxes, 5, 'down')).toBe(5)
  })
})

describe('findTableByNumber', () => {
  const names = ['Bar', 'Patio 1', 'Table 12', 'Table 01', 'Table 21']

  test('never selects a table with a longer number', () => {
    expect(findTableByNumber(names, '12')).toBe(2)
    // Enter would open Table 21 for someone who typed 2.
    expect(findTableByNumber(names, '2')).toBe(-1)
  })

  test('prefers the most common kind of name', () => {
    expect(findTableByNumber(names, '1')).toBe(3)
  })

  test('cycles through tables that share a number', () => {
    expect(findTableByNumber(names, '1', 3)).toBe(1)
    expect(findTableByNumber(names, '1', 1)).toBe(3)
  })

  test('starts at the best match when another table is selected', () => {
    expect(findTableByNumber(names, '1', 4)).toBe(3)
  })

  test('reports no match', () => {
    expect(findTableByNumber(names, '9')).toBe(-1)
  })
})

describe('page shortcuts', () => {
  const keysFor = (role: string) =>
    getAppNavigation('restaurant_1', role)
      .flatMap(group => group.items)
      .flatMap(item => (item.shortcut ? [item.shortcut] : []))

  test('no two pages share a key', () => {
    const keys = keysFor('owner')
    expect(keys.length).toBeGreaterThan(0)
    expect(new Set(keys).size).toBe(keys.length)
  })

  test('staff get no key for a page they cannot open', () => {
    expect(keysFor('owner')).toContain('r')
    expect(keysFor('staff')).not.toContain('r')
  })
})
