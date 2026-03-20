/**
 * @fileoverview Admin Command Search Dialog
 *
 * A global search dialog (⌘K / Ctrl+K) that allows quick navigation
 * across all admin pages. Uses cmdk under the hood via shadcn's
 * CommandDialog component.
 *
 * @module app/(admin)/admin/_components/admin-search
 */

'use client'

import { Search } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { FC, useCallback, useEffect, useState } from 'react'
import { Button } from '~/components/ui/button'
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator
} from '~/components/ui/command'
import { adminNavigation } from '~/lib/admin-navigation'

/**
 * Admin Search Component
 *
 * **Features:**
 * - Opens via ⌘K (Mac) / Ctrl+K (Windows/Linux) keyboard shortcut
 * - Can also be opened programmatically via open/onOpenChange props
 * - Searches across all admin navigation items and sub-items
 * - Groups results by navigation section
 * - Navigates to the selected page on selection
 * - Shows parent context for sub-items (e.g. "Items › Categories")
 *
 * @param {Object} props - Component props
 * @param {boolean} props.open - Whether the search dialog is open
 * @param {(open: boolean) => void} props.onOpenChange - Callback when open state changes
 * @returns {JSX.Element} Command palette dialog for admin navigation search
 */
export const AdminSearch: FC = () => {
  const router = useRouter()

  const [searchOpen, setSearchOpen] = useState(false)

  // Register ⌘K / Ctrl+K keyboard shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setSearchOpen(true)
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  const navigate = useCallback(
    (url: string) => {
      setSearchOpen(false)
      router.push(url)
    },
    [router]
  )

  return (
    <>
      {/* Search trigger */}
      <Button
        variant="outline"
        className="text-muted-foreground relative h-9 w-36 justify-start rounded-md text-sm sm:w-64 sm:pr-12"
        onClick={() => setSearchOpen(true)}
      >
        <Search className="mr-2 size-4" />
        <span className="hidden sm:inline-flex">Search...</span>
        <span className="inline-flex sm:hidden">Search...</span>
        <kbd className="bg-muted pointer-events-none absolute top-[50%] right-1.5 hidden h-5 -translate-y-1/2 items-center gap-1 rounded border px-1.5 font-mono text-[10px] font-medium opacity-100 sm:flex">
          <span className="text-xs">⌘</span>K
        </kbd>
      </Button>

      {/* Search */}
      <CommandDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        title="Search"
        description="Search across all admin pages and settings."
      >
        <Command>
          <CommandInput placeholder="Type to search..." />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>

            {adminNavigation.map((group, groupIndex) => (
              <div key={group.label}>
                {groupIndex > 0 && <CommandSeparator />}
                <CommandGroup heading={group.label}>
                  {group.items.map(item => {
                    // If item has sub-items, render each sub-item
                    if (item.items && item.items.length > 0) {
                      return item.items.map(sub => (
                        <CommandItem
                          key={sub.url}
                          value={`${group.label} ${item.title} ${sub.title}`}
                          onSelect={() => navigate(sub.url)}
                        >
                          {item.icon && <item.icon className="mr-2 size-4" />}
                          <span>
                            {item.title} › {sub.title}
                          </span>
                        </CommandItem>
                      ))
                    }

                    // Render top-level item
                    return (
                      <CommandItem
                        key={item.url}
                        value={`${group.label} ${item.title}`}
                        onSelect={() => navigate(item.url)}
                      >
                        {item.icon && <item.icon className="mr-2 size-4" />}
                        <span>{item.title}</span>
                      </CommandItem>
                    )
                  })}
                </CommandGroup>
              </div>
            ))}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  )
}
