/**
 * Rules for keyboard control of the restaurant dashboard, free of React and
 * the DOM. `~/components/keyboard` wires them to the page.
 */

/** One row of a shortcut list. `or` is a second way to do the same thing. */
export type ShortcutItem = { keys: string[]; or?: string[]; label: string }

/** What the `?` screen lists, besides the pages `getAppNavigation` provides. */
export const SHORTCUT_GROUPS: {
  label: string
  items: ShortcutItem[]
}[] = [
  {
    label: 'Anywhere',
    items: [
      { keys: ['?'], label: 'Show this list' },
      { keys: ['mod', 'K'], label: 'Search pages' },
      { keys: ['mod', 'B'], label: 'Show or hide the sidebar' },
      { keys: ['D'], label: 'Switch between light and dark mode' },
      { keys: ['Esc'], label: 'Close a window or leave a text box' }
    ]
  },
  {
    label: 'Lists',
    items: [
      { keys: ['/'], label: 'Search the list' },
      { keys: ['↑', '↓'], label: 'Select a row' },
      { keys: ['←', '→'], label: 'Previous or next page' },
      { keys: ['Enter'], label: 'Open the selected row' }
    ]
  },
  {
    label: 'Live Sessions',
    items: [
      { keys: ['0-9'], label: 'Type a table number to select it' },
      { keys: ['Enter'], label: 'Open the table or start its session' },
      { keys: ['N'], label: 'Place an order in the open session' },
      { keys: ['B'], label: 'Bill and close the open session' }
    ]
  },
  {
    label: 'Order Cards',
    items: [
      { keys: ['↑', '↓', '←', '→'], label: 'Select an order' },
      { keys: ['Space'], label: 'Move it to the next step' },
      { keys: ['Shift', 'Space'], label: 'Move it back one step' },
      { keys: ['Z'], or: ['mod', 'Z'], label: 'Undo your last move' },
      { keys: ['X'], label: 'Cancel it, after you confirm' },
      { keys: ['Enter'], label: 'Open its details' }
    ]
  },
  {
    label: 'Order Page',
    items: [{ keys: ['Z'], label: 'Move the open order back one step' }]
  },
  {
    label: 'Placing an Order',
    items: [
      { keys: ['↑', '↓'], label: 'Select a dish' },
      { keys: ['Enter'], label: 'Add one' },
      { keys: ['Shift', 'Enter'], label: 'Remove one' },
      { keys: ['mod', 'Enter'], label: 'Place the order' }
    ]
  },
  {
    label: 'Invoices and Payments',
    items: [
      { keys: ['N'], label: 'Create an invoice' },
      { keys: ['Space'], label: 'Tick the selected order' },
      { keys: ['mod', 'Enter'], label: 'Confirm the invoice or bill' },
      { keys: ['P'], label: 'Record a payment on the open invoice' }
    ]
  }
]

type KeyPress = Pick<KeyboardEvent, 'key' | 'code' | 'shiftKey'>

/**
 * The key a shortcut compares against. Letters ignore Caps Lock. Letters and
 * digits fall back to the key's position when the layout types another script,
 * such as Devanagari. The number row types a digit without Shift, even on a
 * French layout, where it types a symbol.
 */
export function shortcutKey({ key, code, shiftKey }: KeyPress): string {
  const digit = shiftKey ? undefined : /^Digit(\d)$/.exec(code)?.[1]
  if (digit) return digit

  const isOtherScript = key.length === 1 && key.charCodeAt(0) > 127
  const character = isOtherScript
    ? /^(?:Key|Digit|Numpad)([A-Z0-9])$/.exec(code)?.[1]
    : undefined
  return (character ?? key).toLowerCase()
}

/** Whether the press is Ctrl Z or Cmd Z. With Shift it means redo. */
export const isUndoPress = (
  event: KeyPress & Pick<KeyboardEvent, 'metaKey' | 'ctrlKey' | 'altKey'>
) =>
  (event.metaKey || event.ctrlKey) &&
  !event.altKey &&
  !event.shiftKey &&
  shortcutKey(event) === 'z'

type Box = { top: number; left: number; width: number }

/** Boxes whose tops differ by less than this many pixels share a row. */
const ROW_TOLERANCE = 8

/**
 * The item above or below `current` in a wrapping grid: the nearest row in
 * that direction, then the closest item in it. Returns `current` at the edge.
 */
export function verticalNeighbor(
  boxes: readonly Box[],
  current: number,
  direction: 'up' | 'down'
): number {
  const from = boxes[current]
  if (!from) return current

  const sign = direction === 'down' ? 1 : -1
  const center = (box: Box) => box.left + box.width / 2

  let best = current
  let bestRow = Infinity
  let bestOffset = Infinity
  boxes.forEach((box, index) => {
    const row = (box.top - from.top) * sign
    if (row < ROW_TOLERANCE) return
    const offset = Math.abs(center(box) - center(from))
    const isNearerRow = row < bestRow - ROW_TOLERANCE
    const isSameRow = Math.abs(row - bestRow) <= ROW_TOLERANCE
    if (isNearerRow || (isSameRow && offset < bestOffset)) {
      best = index
      bestRow = row
      bestOffset = offset
    }
  })
  return best
}

/**
 * The table with exactly the typed number in its name, or -1. A longer number
 * never matches, because Enter would then open a table you did not type.
 *
 * When several share the number, the most common kind of name comes first, so
 * twelve "Table" names beat one "Patio 1". Typing the number again with a match
 * selected moves to the next one.
 */
export function findTableByNumber(
  names: readonly string[],
  typed: string,
  current = -1
): number {
  const wanted = Number(typed)
  const matches = names.flatMap((name, index) =>
    (name.match(/\d+/g) ?? []).some(n => Number(n) === wanted) ? [index] : []
  )

  const kindOf = (index: number) => names[index]?.replace(/\d+/g, '')
  const kindSize = (index: number) =>
    names.filter((_, other) => kindOf(other) === kindOf(index)).length
  const ranked = matches.toSorted((a, b) => kindSize(b) - kindSize(a))

  // `indexOf` gives -1 when no match is selected, which starts at the first.
  return ranked[(ranked.indexOf(current) + 1) % ranked.length] ?? -1
}
