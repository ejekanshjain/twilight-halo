import type Decimal from 'decimal.js'
import { toDecimal } from './calculation'

/**
 * Shared add-on selection logic used by both the customer menu and the staff
 * (app) order flows. Keeping the validation + pricing here guarantees the cart,
 * the menu order action and the staff session order action all agree on what a
 * valid selection is and how much it costs.
 */

export type AddOnOption = {
  id: string
  name: string
  price: string
  isAvailable: boolean
}

export type AddOnGroup = {
  id: string
  name: string
  isRequired: boolean
  minSelections: number
  maxSelections?: number | null
  addOns: AddOnOption[]
}

export type ResolvedAddOn = {
  addOnId: string
  name: string
  price: number
  groupId: string
}

export type AddOnResolution =
  | { valid: true; addOns: ResolvedAddOn[]; addOnPriceTotal: Decimal }
  | { valid: false; reason: string }

/**
 * Validate a set of selected add-on ids against an item's add-on groups and
 * resolve them to their priced details.
 *
 * Rules (identical to the customer menu):
 * - every selected id must map to an available add-on of one of the groups;
 * - required groups must have at least one selection;
 * - `minSelections` / `maxSelections` per group must be respected.
 */
export function resolveAddOnSelection(
  groups: AddOnGroup[],
  selectedAddOnIds: readonly string[]
): AddOnResolution {
  const available = new Map<string, { option: AddOnOption; groupId: string }>()
  for (const group of groups) {
    for (const option of group.addOns) {
      if (option.isAvailable) {
        available.set(option.id, { option, groupId: group.id })
      }
    }
  }

  const addOns: ResolvedAddOn[] = []
  const countByGroup: Record<string, number> = {}
  let addOnPriceTotal = toDecimal(0)

  for (const id of [...new Set(selectedAddOnIds)]) {
    const match = available.get(id)
    if (!match) {
      return { valid: false, reason: 'A selected add-on is unavailable.' }
    }

    addOnPriceTotal = addOnPriceTotal.add(match.option.price)
    countByGroup[match.groupId] = (countByGroup[match.groupId] ?? 0) + 1
    addOns.push({
      addOnId: id,
      name: match.option.name,
      price: toDecimal(match.option.price).toNumber(),
      groupId: match.groupId
    })
  }

  for (const group of groups) {
    const chosen = countByGroup[group.id] ?? 0

    if (group.isRequired && chosen === 0) {
      return { valid: false, reason: `Select options for “${group.name}”.` }
    }
    if (group.minSelections && chosen < group.minSelections) {
      return {
        valid: false,
        reason: `Pick at least ${group.minSelections} option${
          group.minSelections === 1 ? '' : 's'
        } for “${group.name}”.`
      }
    }
    if (group.maxSelections && chosen > group.maxSelections) {
      return {
        valid: false,
        reason: `Pick up to ${group.maxSelections} option${
          group.maxSelections === 1 ? '' : 's'
        } for “${group.name}”.`
      }
    }
  }

  return { valid: true, addOns, addOnPriceTotal }
}
