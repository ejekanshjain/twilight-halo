'use client'

import { Check, ChevronsUpDown } from 'lucide-react'
import { useState } from 'react'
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
import { COUNTRIES, getCountry, isCountryCode } from '~/lib/country'

/**
 * Searchable list of the countries a restaurant can be created in.
 *
 * The value is the ISO code the country registry keys on. Each row shows the
 * currency the country fixes, so you can see it before you pick.
 */
export function CountryPicker({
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
  const selected = isCountryCode(value) ? getCountry(value) : null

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
          <span
            className={cn('truncate', !selected && 'text-muted-foreground')}
          >
            {selected ? selected.name : 'Select country'}
          </span>
          <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) p-0"
      >
        <Command>
          <CommandInput placeholder="Search country or currency…" />
          <CommandList>
            <CommandEmpty>No matching country.</CommandEmpty>
            <CommandGroup>
              {COUNTRIES.map(country => (
                <CommandItem
                  key={country.code}
                  value={`${country.name} ${country.code} ${country.currencyCode}`}
                  data-checked={country.code === value}
                  className="grid grid-cols-[1rem_minmax(0,1fr)_2.5rem] items-center gap-2 [&>svg:last-child]:hidden"
                  onSelect={() => {
                    onChange(country.code)
                    setOpen(false)
                  }}
                >
                  <Check
                    className={cn(
                      'size-4 justify-self-center',
                      country.code === value ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  <span className="truncate">{country.name}</span>
                  <span className="text-muted-foreground text-right text-xs tabular-nums">
                    {country.currencyCode}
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
