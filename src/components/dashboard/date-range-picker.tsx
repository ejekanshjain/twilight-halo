'use client'

import { CalendarIcon, CheckIcon, ChevronDownIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { DateRange } from 'react-day-picker'
import { Button } from '~/components/ui/button'
import { Calendar } from '~/components/ui/calendar'
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from '~/components/ui/popover'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '~/components/ui/tabs'
import { cn } from '~/lib/cn'
import { MAX_DASHBOARD_RANGE_DAYS } from '~/lib/constants'
import { lastInclusiveInstant } from '~/lib/dashboard-range'
import { formatDate } from '~/lib/format-date'
import { formatDateKey, localDateFromDateKey } from '~/lib/timezone'
import {
  PRESET_LABELS,
  QUICK_PRESETS,
  useDashboardRange,
  type RangePreset
} from './use-dashboard-range'

/**
 * Date-range control for dashboards. It has two tabs: date presets
 * (Today / 7d / 30d / 90d) and a custom calendar range. Range state lives in
 * the URL via {@link useDashboardRange}.
 *
 * Pass the restaurant's `timeZone` so the range and its label describe the
 * restaurant's calendar days rather than the viewer's.
 */
export function DateRangePicker({ timeZone }: { timeZone?: string }) {
  const {
    preset,
    from,
    to,
    customFrom,
    customTo,
    setPreset,
    setCustom,
    timeZone: zone
  } = useDashboardRange(timeZone)
  const [open, setOpen] = useState(false)
  // customFrom/customTo are plain YYYY-MM-DD keys; the calendar needs naive Dates.
  const [draft, setDraft] = useState<DateRange | undefined>(
    customFrom && customTo
      ? {
          from: localDateFromDateKey(customFrom),
          to: localDateFromDateKey(customTo)
        }
      : undefined
  )

  // The calendar deals in naive dates, so the restaurant's today has to be
  // expressed as one: a viewer behind the restaurant would otherwise be unable
  // to select the day it is already trading in.
  const localToday = useMemo(
    () => localDateFromDateKey(formatDateKey(new Date(), zone)),
    [zone]
  )

  // Custom `to` is exclusive (start of the day after the inclusive end). Label
  // the last included day so "1–3 March" does not read as "1–4 March".
  const label =
    preset === 'custom'
      ? `${formatDate(from, { short: true, noYear: true, timeZone: zone })} - ${formatDate(lastInclusiveInstant(to), { short: true, timeZone: zone })}`
      : PRESET_LABELS[preset]

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className="w-full justify-start gap-2 font-normal sm:w-auto sm:min-w-52"
        >
          <CalendarIcon data-icon="inline-start" />
          <span className="truncate">{label}</span>
          <ChevronDownIcon
            data-icon="inline-end"
            className="ml-auto opacity-60"
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto overflow-hidden p-0">
        <Tabs
          defaultValue={preset === 'custom' ? 'custom' : 'presets'}
          className="gap-0"
        >
          <div className="border-b p-2">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="presets">Presets</TabsTrigger>
              <TabsTrigger value="custom">Custom</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="presets" className="p-2">
            <div className="grid w-56 gap-0.5">
              {QUICK_PRESETS.map(p => {
                const active = preset === p
                return (
                  <Button
                    key={p}
                    size="sm"
                    variant={active ? 'secondary' : 'ghost'}
                    className="justify-start font-normal"
                    onClick={() => {
                      setPreset(p as RangePreset)
                      setOpen(false)
                    }}
                  >
                    {PRESET_LABELS[p]}
                    {active ? (
                      <CheckIcon data-icon="inline-end" className="ml-auto" />
                    ) : null}
                  </Button>
                )
              })}
            </div>
          </TabsContent>

          <TabsContent value="custom" className="p-0">
            <Calendar
              mode="range"
              max={MAX_DASHBOARD_RANGE_DAYS - 1}
              numberOfMonths={1}
              defaultMonth={draft?.from ?? from}
              selected={draft}
              onSelect={setDraft}
              disabled={{ after: localToday }}
              className={cn('p-3')}
            />
            <div className="flex items-center justify-between gap-2 border-t p-2">
              <span className="text-muted-foreground truncate px-1 text-xs">
                {draft?.from && draft?.to
                  ? `${formatDate(draft.from, { short: true, noYear: true })} - ${formatDate(draft.to, { short: true, noYear: true })}`
                  : 'Pick a start and end date'}
              </span>
              <Button
                size="sm"
                disabled={!draft?.from || !draft?.to}
                onClick={() => {
                  if (draft?.from && draft?.to) {
                    setCustom(draft.from, draft.to)
                    setOpen(false)
                  }
                }}
              >
                Apply
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </PopoverContent>
    </Popover>
  )
}
