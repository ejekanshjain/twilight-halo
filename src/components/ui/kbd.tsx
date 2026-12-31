'use client'

import * as React from 'react'
import { useSyncExternalStore } from 'react'
import { cn } from '~/lib/cn'

const noSubscription = () => () => {}

/** The command key's name on this computer: `⌘` on Apple devices, else `Ctrl`. */
const useModifierName = () =>
  useSyncExternalStore(
    noSubscription,
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'),
    () => 'Ctrl'
  )

/** One key cap. Pass `mod` for the command key of the reader's computer. */
function Kbd({ className, children, ...props }: React.ComponentProps<'kbd'>) {
  const modifier = useModifierName()

  return (
    <kbd
      data-slot="kbd"
      className={cn(
        'bg-muted text-muted-foreground pointer-events-none inline-flex h-5 min-w-5 items-center justify-center rounded border px-1.5 font-mono text-[10px] font-medium select-none',
        className
      )}
      {...props}
    >
      {children === 'mod' ? modifier : children}
    </kbd>
  )
}

/** The keys of one shortcut, and its second way if it has one. */
function ShortcutKeys({ keys, or }: { keys: string[]; or?: string[] }) {
  const caps = (list: string[]) => list.map(key => <Kbd key={key}>{key}</Kbd>)

  return (
    <span className="inline-flex items-center gap-1">
      {caps(keys)}
      {or ? (
        <>
          <span className="text-muted-foreground text-xs">or</span>
          {caps(or)}
        </>
      ) : null}
    </span>
  )
}

export { Kbd, ShortcutKeys }
