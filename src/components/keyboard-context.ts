'use client'

import { createContext, useContext } from 'react'

/**
 * Set by `KeyboardProvider`. It sits apart from the provider so the dialog
 * parts can read it without importing the shortcut list, which is a dialog.
 */
export const KeyboardContext = createContext<{
  enabled: boolean
  openHelp: () => void
} | null>(null)

/**
 * Closes the menu a window was opened from. `DropdownMenu` sets it, and every
 * window clears it for its own content, so only the outermost one closes it.
 */
export const MenuCloseContext = createContext<(() => void) | null>(null)

/** Whether this is the restaurant dashboard, the one place with shortcuts. */
export const useHasKeyboard = () => useContext(KeyboardContext) !== null
