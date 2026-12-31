'use client'

import type { ReactNode } from 'react'
import { KeyboardProvider } from '~/components/keyboard'
import { useAppNavigation } from './use-app-navigation'

/** Turns on keyboard shortcuts for the pages this member can open. */
export function AppKeyboard({
  restaurants,
  children
}: {
  restaurants: { id: string; role: string }[]
  children: ReactNode
}) {
  return (
    <KeyboardProvider navigation={useAppNavigation(restaurants)}>
      {children}
    </KeyboardProvider>
  )
}
