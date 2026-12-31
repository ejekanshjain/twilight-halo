'use client'

/**
 * Keyboard control for the restaurant dashboard. Screens add their own keys
 * with `useShortcut` and `useArrowKeys`. Both stay silent outside
 * `KeyboardProvider`, so shared parts such as `DataTable` can use them
 * without changing the platform admin.
 */

import { useRouter } from 'next/navigation'
import {
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject
} from 'react'
import { KeyboardContext, useHasKeyboard } from '~/components/keyboard-context'
import type { SidebarNavGroup } from '~/components/navigation-sidebar'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '~/components/ui/dialog'
import { Kbd, ShortcutKeys } from '~/components/ui/kbd'
import { Label } from '~/components/ui/label'
import { Switch } from '~/components/ui/switch'
import {
  setShortcutsEnabled,
  useShortcutsEnabled
} from '~/hooks/use-shortcuts-enabled'
import { cn } from '~/lib/cn'
import { GO_TO_TIMEOUT_MS } from '~/lib/constants'
import { isPageFree, isPagePress, isTypingTarget } from '~/lib/keyboard-events'
import {
  isUndoPress,
  SHORTCUT_GROUPS,
  shortcutKey,
  verticalNeighbor,
  type ShortcutItem
} from '~/lib/shortcuts'

/** Opens the shortcut list from a button or the page search. */
export const useKeyboardHelp = () => useContext(KeyboardContext)?.openHelp

/**
 * The physical key whose shortcut last ran. While it stays down, its repeats
 * are dropped, so holding N opens a window without typing into it.
 */
let heldShortcut: string | null = null

/**
 * Runs `handler` when someone presses `keys` outside a field or window.
 * Holding a key runs it once. Return `false` to leave the key to the browser.
 */
export function useShortcut(
  keys: string | readonly string[],
  handler: (event: KeyboardEvent) => boolean | void,
  isAvailable = true
) {
  const enabled = useContext(KeyboardContext)?.enabled && isAvailable
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat || !isPagePress(event)) return
    if (![keys].flat().includes(shortcutKey(event))) return
    if (handler(event) === false) return
    heldShortcut = event.code
    event.preventDefault()
  })

  useEffect(() => {
    if (!enabled) return
    const listener = (event: KeyboardEvent) => onKeyDown(event)
    document.addEventListener('keydown', listener)
    return () => document.removeEventListener('keydown', listener)
  }, [enabled])
}

/**
 * Runs `handler` on Z, and on Ctrl Z or Cmd Z, which stay on when single-key
 * shortcuts are off. Return `false` when there is nothing to undo.
 */
export function useUndoShortcut(handler: (event: KeyboardEvent) => boolean) {
  const hasKeyboard = useHasKeyboard()
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!isUndoPress(event) || !isPageFree(event)) return
    if (event.repeat || handler(event)) event.preventDefault()
  })

  useShortcut('z', handler)

  useEffect(() => {
    if (!hasKeyboard) return
    const listener = (event: KeyboardEvent) => onKeyDown(event)
    document.addEventListener('keydown', listener)
    return () => document.removeEventListener('keydown', listener)
  }, [hasKeyboard])
}

/** `aria-keyshortcuts` for a button, or nothing while shortcuts are off. */
export function useAriaShortcut() {
  const enabled = useContext(KeyboardContext)?.enabled
  return (key: string) => (enabled ? key : undefined)
}

const ARROW_ITEM = '[data-arrow-item]'
const ARROW_LIST = '[data-arrow-list]'

/** The part of an arrow item that takes focus: itself, or its first control. */
function focusTarget(item: HTMLElement) {
  const control = 'a[href], button:not(:disabled)'
  return item.matches(control) ? item : item.querySelector<HTMLElement>(control)
}

function focusableItems(container: HTMLElement | null) {
  return Array.from(
    container?.querySelectorAll<HTMLElement>(ARROW_ITEM) ?? []
  ).filter(focusTarget)
}

/**
 * Focuses an arrow item and scrolls it clear of the sticky header. Turn
 * `scroll` off when the person did not ask to go there.
 */
export function focusArrowItem(
  item: HTMLElement | undefined,
  { scroll = true } = {}
) {
  if (!item) return
  focusTarget(item)?.focus({ preventScroll: true })
  if (scroll) item.scrollIntoView({ block: 'nearest' })
}

/** Moves from a search box into the list below it. */
export const focusFirstArrowItem = (container: HTMLElement | null) =>
  focusArrowItem(focusableItems(container)[0])

/**
 * Moves focus with the arrow keys between the `data-arrow-item` elements in
 * `containerRef`. Left and right step through them, unless `onSideways` takes
 * those keys. On a page with several lists, mark each one `data-arrow-list` so
 * the keys stay in the list you are using.
 */
export function useArrowKeys(
  containerRef: RefObject<HTMLElement | null>,
  onSideways?: (step: 1 | -1) => void
) {
  const isActive = useHasKeyboard()
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!event.key.startsWith('Arrow')) return
    if (event.shiftKey || !isPagePress(event)) return
    const activeList = document.activeElement?.closest(ARROW_LIST)
    if (
      activeList &&
      activeList !== containerRef.current?.closest(ARROW_LIST)
    ) {
      return
    }

    const step =
      event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1
    const isSideways = event.key === 'ArrowLeft' || event.key === 'ArrowRight'

    if (isSideways && onSideways) {
      event.preventDefault()
      if (!event.repeat) onSideways(step)
      return
    }

    const items = focusableItems(containerRef.current)
    if (!items.length) return
    event.preventDefault()

    const current = items.findIndex(item =>
      item.contains(document.activeElement)
    )
    if (current === -1) return focusArrowItem(items[0])

    const next = isSideways
      ? current + step
      : verticalNeighbor(
          items.map(item => item.getBoundingClientRect()),
          current,
          step === 1 ? 'down' : 'up'
        )
    focusArrowItem(items[next])
  })

  useEffect(() => {
    if (!isActive) return
    const listener = (event: KeyboardEvent) => onKeyDown(event)
    // Inside a row, go first: a row's menu button would open on the down arrow.
    // Elsewhere go last, so tabs and other controls keep their own arrows.
    const rowListener = (event: KeyboardEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) return
      onKeyDown(event)
      if (event.defaultPrevented) event.stopPropagation()
    }
    document.addEventListener('keydown', rowListener, true)
    document.addEventListener('keydown', listener)
    return () => {
      document.removeEventListener('keydown', rowListener, true)
      document.removeEventListener('keydown', listener)
    }
  }, [isActive, containerRef])
}

/**
 * Focuses a window itself instead of its first control, which may be Cancel.
 * Pass it as `onOpenAutoFocus`. Tab then starts at the first control.
 */
export function focusWindow(event: Event) {
  event.preventDefault()
  ;(event.currentTarget as HTMLElement).focus()
}

/**
 * Moves focus up and down between the checkboxes of a list inside a window.
 * Pass it as the list's `onKeyDown`.
 */
export function moveBetweenCheckboxes(event: React.KeyboardEvent<HTMLElement>) {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  const boxes = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>(
      '[role=checkbox]:not(:disabled)'
    )
  )
  const current = boxes.indexOf(document.activeElement as HTMLElement)
  if (current === -1) return
  event.preventDefault()
  boxes[current + (event.key === 'ArrowDown' ? 1 : -1)]?.focus()
}

/**
 * The key for a button, shown inside it. Hidden on touch screens and while
 * shortcuts are off. Screen readers get `aria-keyshortcuts` on the button.
 */
export function ShortcutHint({
  keys,
  className
}: {
  keys: string[]
  className?: string
}) {
  const context = useContext(KeyboardContext)
  // Enter, with or without Ctrl, works in every window, switch on or off.
  if (!context || (!context.enabled && !keys.includes('Enter'))) return null

  return (
    <span
      aria-hidden
      className={cn(
        'ml-1 inline-flex gap-0.5 max-sm:hidden pointer-coarse:hidden',
        className
      )}
    >
      {keys.map(key => (
        <Kbd
          key={key}
          className="h-4 min-w-4 border-current/30 bg-transparent px-1 text-current opacity-80"
        >
          {key}
        </Kbd>
      ))}
    </span>
  )
}

/** Shows the keys typed so far, for shortcuts that take more than one. */
export function KeyEcho({ text }: { text: string | null }) {
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center"
    >
      {text ? (
        <span className="bg-foreground text-background rounded-full px-4 py-2 text-sm font-medium shadow-lg">
          {text}
        </span>
      ) : null}
    </div>
  )
}

export function KeyboardProvider({
  navigation,
  children
}: {
  navigation: SidebarNavGroup[]
  children: ReactNode
}) {
  const enabled = useShortcutsEnabled()
  const [helpOpen, setHelpOpen] = useState(false)
  const value = useMemo(
    () => ({ enabled, openHelp: () => setHelpOpen(true) }),
    [enabled]
  )

  return (
    <KeyboardContext.Provider value={value}>
      {children}
      <GlobalKeys navigation={navigation} />
      <KeyboardHelp
        navigation={navigation}
        open={helpOpen}
        onOpenChange={setHelpOpen}
      />
    </KeyboardContext.Provider>
  )
}

/** Keys that work on every page: `G` then a letter, `?`, and Escape. */
function GlobalKeys({ navigation }: { navigation: SidebarNavGroup[] }) {
  const router = useRouter()
  const context = useContext(KeyboardContext)
  const [isGoingTo, setIsGoingTo] = useState(false)

  useEffect(() => {
    if (!isGoingTo) return
    const timer = setTimeout(() => setIsGoingTo(false), GO_TO_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [isGoingTo])

  useShortcut('?', () => context?.openHelp())

  useEffect(() => {
    // Runs before the page letters below, which mark their own key as held.
    // A held Enter must not press the button of the window it opened, or save
    // a form twice. Text areas keep it for new lines.
    const ignoreHeldKeys = (event: KeyboardEvent) => {
      if (!event.repeat) {
        heldShortcut = null
        return
      }
      const isHeldEnter =
        event.key === 'Enter' && !(event.target instanceof HTMLTextAreaElement)
      if (!isHeldEnter && event.code !== heldShortcut) return
      event.preventDefault()
      event.stopPropagation()
    }
    window.addEventListener('keydown', ignoreHeldKeys, true)
    return () => window.removeEventListener('keydown', ignoreHeldKeys, true)
  }, [])

  const onGoTo = useEffectEvent((event: KeyboardEvent) => {
    // A modifier pressed on its own is not the second key.
    if (event.repeat || ['Shift', 'CapsLock'].includes(event.key)) return
    // Tab, an arrow, Escape, or a Ctrl or Cmd press means you changed your mind.
    if (isGoingTo && (event.key.length > 1 || !isPagePress(event))) {
      setIsGoingTo(false)
      return
    }
    if (!isPagePress(event)) return
    const key = shortcutKey(event)

    if (isGoingTo) {
      setIsGoingTo(false)
      const page = navigation
        .flatMap(group => group.items)
        .find(item => item.shortcut === key)
      // Always take the second key, so a wrong letter after `G` does nothing
      // instead of running that letter's own shortcut.
      heldShortcut = event.code
      event.preventDefault()
      if (page) router.push(page.url)
      return
    }
    if (key === 'g') setIsGoingTo(true)
  })

  useEffect(() => {
    if (!context?.enabled) return
    const listener = (event: KeyboardEvent) => onGoTo(event)
    // Capture, so the second key is taken before any page shortcut sees it.
    window.addEventListener('keydown', listener, true)
    return () => window.removeEventListener('keydown', listener, true)
  }, [context?.enabled])

  useEffect(() => {
    // Escape leaves a text box, which frees the keys again. The browser first
    // uses it to clear a search box that has text.
    const leaveField = (event: KeyboardEvent) => {
      const field = event.target
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (!isTypingTarget(field) || !(field instanceof HTMLElement)) return
      if (field.closest('[role=dialog], [role=alertdialog]')) return
      const isFilledSearch =
        field instanceof HTMLInputElement &&
        field.type === 'search' &&
        field.value !== ''
      if (!isFilledSearch) field.blur()
      // Firefox leaves the text in place, so leave the box instead.
      else setTimeout(() => field.value !== '' && field.blur())
    }
    document.addEventListener('keydown', leaveField)
    return () => document.removeEventListener('keydown', leaveField)
  }, [])

  return <KeyEcho text={isGoingTo ? 'G, then a page letter…' : null} />
}

function KeyboardHelp({
  navigation,
  open,
  onOpenChange
}: {
  navigation: SidebarNavGroup[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const enabled = useShortcutsEnabled()
  const listRef = useRef<HTMLDivElement>(null)
  const pages: ShortcutItem[] = navigation
    .flatMap(group => group.items)
    .flatMap(item =>
      item.shortcut
        ? [{ keys: ['G', item.shortcut.toUpperCase()], label: item.title }]
        : []
    )
  const groups = [
    ...(pages.length ? [{ label: 'Go To', items: pages }] : []),
    ...SHORTCUT_GROUPS
  ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
        onOpenAutoFocus={event => {
          // Start on the list, so the arrows scroll it and a stray Space
          // cannot flip the switch.
          event.preventDefault()
          listRef.current?.focus()
        }}
      >
        <DialogHeader className="shrink-0 border-b px-6 pt-6 pb-4">
          <DialogTitle>Keyboard Shortcuts</DialogTitle>
          <DialogDescription>
            Shortcuts pause while you type or have a window open.
          </DialogDescription>
        </DialogHeader>

        <div
          ref={listRef}
          tabIndex={0}
          role="region"
          aria-label="Shortcut list"
          className="min-h-0 flex-1 overflow-y-auto px-6 py-5 outline-none sm:columns-2 sm:gap-10"
        >
          {groups.map(group => (
            <section key={group.label} className="mb-6 break-inside-avoid">
              <h3 className="mb-2 text-sm font-semibold">{group.label}</h3>
              <dl className="space-y-1.5">
                {group.items.map(item => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-4"
                  >
                    <dt className="text-muted-foreground">{item.label}</dt>
                    <dd className="shrink-0">
                      <ShortcutKeys keys={item.keys} or={item.or} />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-4 border-t px-6 py-4">
          <div>
            <Label htmlFor="single-key-shortcuts">Single-key shortcuts</Label>
            <p className="text-muted-foreground mt-1 text-xs">
              Turn off shortcuts that use one key, such as N, Space, or ?, in
              this browser. The arrow keys and Enter keep working.
            </p>
          </div>
          <Switch
            id="single-key-shortcuts"
            checked={enabled}
            onCheckedChange={setShortcutsEnabled}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
