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

export const AdminSearch: FC = () => {
  const router = useRouter()

  const [searchOpen, setSearchOpen] = useState(false)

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
