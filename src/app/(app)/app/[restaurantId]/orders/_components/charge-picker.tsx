'use client'

import { Checkbox } from '~/components/ui/checkbox'
import { Label } from '~/components/ui/label'
import { chargeValueLabel, type ChargeType } from '~/lib/charges-domain'

export type ChargeOption = {
  /** Registry id, or the order's own charge row id once the registry row is gone. */
  id: string
  name: string
  type: ChargeType
  value: string
}

/**
 * Checkbox list of the charges an order can carry. Used where staff place an
 * order and where they edit one, so both read the same way.
 */
export function ChargePicker({
  options,
  selected,
  onChange,
  currencyCode,
  disabled
}: {
  options: readonly ChargeOption[]
  selected: readonly string[]
  onChange: (ids: string[]) => void
  currencyCode: string
  disabled?: boolean
}) {
  if (!options.length) return null

  const toggle = (id: string, checked: boolean) =>
    onChange(
      checked
        ? [...selected, id]
        : selected.filter(selectedId => selectedId !== id)
    )

  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="mb-2 text-sm font-semibold">Charges</legend>
      {options.map(option => {
        const id = `charge-option-${option.id}`
        return (
          <div key={option.id} className="flex items-center gap-2 text-sm">
            <Checkbox
              id={id}
              checked={selected.includes(option.id)}
              onCheckedChange={checked => toggle(option.id, checked === true)}
              disabled={disabled}
            />
            <Label htmlFor={id} className="flex-1 font-normal">
              {option.name}
            </Label>
            <span className="text-muted-foreground text-xs">
              {chargeValueLabel(option, currencyCode)}
            </span>
          </div>
        )
      })}
    </fieldset>
  )
}
