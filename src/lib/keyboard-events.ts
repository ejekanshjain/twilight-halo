/** Page checks shared by every keyboard shortcut. Browser only. */

/** Whether the element uses letter keys itself: a field or a select. */
export function isTypingTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.matches('input, textarea, select, [role=combobox]'))
  )
}

const OPEN_OVERLAY = ['dialog', 'alertdialog', 'menu', 'listbox']
  .map(role => `[role=${role}][data-state=open]`)
  .join()

/** A window that is fading out. It still holds focus but no longer needs it. */
const CLOSING_WINDOW =
  '[role=dialog][data-state=closed], [role=alertdialog][data-state=closed]'

export const isInClosingWindow = (target: EventTarget | null) =>
  target instanceof Element && target.closest(CLOSING_WINDOW) !== null

/** Whether a dialog, menu, or select list is open and owns the keyboard. */
export const isOverlayOpen = () => document.querySelector(OPEN_OVERLAY) !== null

/** Whether no field, menu, or window needs a key press, so the page may use it. */
export const isPageFree = (event: KeyboardEvent) =>
  !event.defaultPrevented &&
  (!isTypingTarget(event.target) || isInClosingWindow(event.target)) &&
  !isOverlayOpen()

/** Whether a press without Ctrl, Cmd, or Alt is free for the page. */
export const isPagePress = (event: KeyboardEvent) =>
  !event.metaKey && !event.ctrlKey && !event.altKey && isPageFree(event)

/**
 * Whether an input method is using the key to pick characters. Safari reports
 * the Enter that ends it as an ordinary press with the key code 229.
 */
export const isComposing = (event: KeyboardEvent) =>
  event.isComposing || event.keyCode === 229

/** Whether the press is Ctrl Enter or Cmd Enter, which confirms a window. */
export const isConfirmPress = (event: {
  key: string
  metaKey: boolean
  ctrlKey: boolean
}) => event.key === 'Enter' && (event.metaKey || event.ctrlKey)
