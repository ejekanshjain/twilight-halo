'use client'

import { useSyncExternalStore } from 'react'

const STORAGE_KEY = 'keyboard-shortcuts'
const listeners = new Set<() => void>()

// Holds the choice for this visit when the browser blocks storage.
let fallback = true

/** Whether single-key shortcuts are on in this browser. They start on. */
export function areShortcutsEnabled() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off'
  } catch {
    return fallback
  }
}

export function setShortcutsEnabled(enabled: boolean) {
  fallback = enabled
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off')
  } catch {}
  listeners.forEach(listener => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

export const useShortcutsEnabled = () =>
  useSyncExternalStore(subscribe, areShortcutsEnabled, () => true)
