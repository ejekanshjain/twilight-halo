'use client'

import { useContext, useRef } from 'react'
import { MenuCloseContext, useHasKeyboard } from '~/components/keyboard-context'

type FocusHandler = ((event: Event) => void) | undefined

/**
 * Remembers the focused element and returns a way to find it later. A refetch
 * can rebuild it, so an id finds its replacement. A menu item is gone once its
 * menu closes, so the menu's button stands in for it.
 */
function rememberFocus() {
  const element = document.activeElement
  const menuButtonId = element
    ?.closest('[role=menu]')
    ?.getAttribute('aria-labelledby')

  return () => {
    if (element?.isConnected) return element
    const id = menuButtonId || element?.id
    return id ? document.getElementById(id) : null
  }
}

/** Focusing a text box on a touch screen would bring the keyboard back up. */
const opensTouchKeyboard = (element: HTMLElement) =>
  element.matches('input, textarea') &&
  window.matchMedia('(pointer: coarse)').matches

/**
 * Gives focus back to whatever had it before a window opened. Radix returns it
 * only to a `DialogTrigger`, so a window opened from state would drop it.
 * Spread the result on the window's content. Works in the restaurant dashboard
 * and leaves windows elsewhere to Radix.
 */
export function useReturnFocus({
  onOpenAutoFocus,
  onCloseAutoFocus
}: {
  onOpenAutoFocus?: FocusHandler
  onCloseAutoFocus?: FocusHandler
}) {
  const hasKeyboard = useHasKeyboard()
  const closeMenu = useContext(MenuCloseContext)
  const findOpener = useRef<(() => Element | null) | null>(null)

  if (!hasKeyboard) return { onOpenAutoFocus, onCloseAutoFocus }

  return {
    onOpenAutoFocus: (event: Event) => {
      findOpener.current = rememberFocus()
      onOpenAutoFocus?.(event)
    },
    onCloseAutoFocus: (event: Event) => {
      onCloseAutoFocus?.(event)
      if (event.defaultPrevented) return

      // The menu gives focus back to its own button.
      if (closeMenu) {
        event.preventDefault()
        closeMenu()
        return
      }

      // The page already moved focus on purpose while the window closed. A
      // window underneath focuses itself as a stopgap, which does not count.
      const focused = document.activeElement
      if (
        focused &&
        focused !== document.body &&
        !focused.matches('[role=dialog], [role=alertdialog]')
      ) {
        event.preventDefault()
        return
      }

      const element = findOpener.current?.()
      // Otherwise Radix falls back to the trigger.
      if (!(element instanceof HTMLElement) || element === document.body) return
      event.preventDefault()
      if (!opensTouchKeyboard(element)) element.focus({ preventScroll: true })
    }
  }
}
