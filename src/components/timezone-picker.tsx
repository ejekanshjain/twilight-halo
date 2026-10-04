'use client'

import { Check, ChevronsUpDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '~/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from '~/components/ui/command'
import { useFieldControlId } from '~/components/ui/field-context'
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from '~/components/ui/popover'
import { cn } from '~/lib/cn'
import { resolveTimeZone, timeZoneLabel } from '~/lib/timezone'

type Zone = { name: string; offset: string; search: string }

const describeZone = (name: string): Zone => ({
  name,
  offset: timeZoneLabel(name),
  // Searching for "Kolkata" should not require typing the region first.
  search: `${name.replaceAll('_', ' ').replaceAll('/', ' ')} ${timeZoneLabel(name)}`
})

let cachedZones: Zone[] | null = null

/** Every zone this runtime knows, described once per page load. */
function allZones(): Zone[] {
  cachedZones ??=
    typeof Intl.supportedValuesOf === 'function'
      ? Intl.supportedValuesOf('timeZone').map(describeZone)
      : []
  return cachedZones
}

/**
 * Searchable list of IANA time zones.
 *
 * The stored zone drives every date the restaurant sees, its order numbering,
 * and its quota resets, and only an exact identifier such as `Asia/Kolkata`
 * works. Typing it by hand is unreasonable, so the value is always picked from
 * the runtime's own zone database.
 */
export function TimezonePicker({
  value,
  onChange,
  invalid,
  id
}: {
  value: string
  onChange: (value: string) => void
  invalid?: boolean
  id?: string
}) {
  const controlId = useFieldControlId(id)
  const [open, setOpen] = useState(false)

  const zones = useMemo(() => {
    const base = allZones()
    // Keep whatever is already stored selectable, even if this runtime's zone
    // database does not list it.
    return value && !base.some(zone => zone.name === value)
      ? [describeZone(value), ...base]
      : base
  }, [value])

  const selected = zones.find(zone => zone.name === value)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={controlId}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid}
          className="w-full justify-between font-normal"
        >
          <span className={cn('truncate', !value && 'text-muted-foreground')}>
            {selected
              ? `${selected.name} (${selected.offset})`
              : 'Select time zone'}
          </span>
          <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) p-0"
      >
        <Command>
          <CommandInput placeholder="Search city or region…" />
          <CommandList>
            <CommandEmpty>No matching time zone.</CommandEmpty>
            <CommandGroup>
              {zones.map(zone => (
                <CommandItem
                  key={zone.name}
                  value={zone.search}
                  data-checked={zone.name === value}
                  className="grid grid-cols-[1rem_minmax(0,1fr)_auto] items-center gap-2 [&>svg:last-child]:hidden"
                  onSelect={() => {
                    onChange(zone.name)
                    setOpen(false)
                  }}
                >
                  <Check
                    className={cn(
                      'size-4 justify-self-center',
                      zone.name === value ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  <span className="truncate">{zone.name}</span>
                  <span className="text-muted-foreground text-right text-xs tabular-nums">
                    {zone.offset}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

/** The viewer's own zone, for defaulting a new restaurant. */
export function browserTimeZone(): string {
  return resolveTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone)
}
