/**
 * @fileoverview Which contact details the guest checkout asks for.
 *
 * Each restaurant sets phone and email to required, optional, or off. At least
 * one stays required, so staff can reach every guest who orders. The module
 * has no dependencies, so the checkout form and the server share its rules.
 *
 * @module lib/guest-details
 */

/**
 * How the guest checkout treats one contact field. Matches the database enum
 * `guest_field_mode_enum`, which a test keeps in step with this list.
 */
export const GUEST_FIELD_MODES = ['required', 'optional', 'off'] as const
export type GuestFieldMode = (typeof GUEST_FIELD_MODES)[number]

export const GUEST_FIELD_MODE_LABELS: Record<GuestFieldMode, string> = {
  required: 'Required',
  optional: 'Optional',
  off: 'Off'
}

export const GUEST_CONTACT_REQUIRED_MESSAGE =
  'Make phone or email required, so your team can reach every guest who orders'

export type GuestDetailsSettings = {
  guestPhoneMode: GuestFieldMode
  guestEmailMode: GuestFieldMode
}

type GuestContactInput = {
  customerPhone?: string | null
  customerEmail?: string | null
}

export function hasRequiredGuestContact(settings: GuestDetailsSettings) {
  return (
    settings.guestPhoneMode === 'required' ||
    settings.guestEmailMode === 'required'
  )
}

/**
 * Required contact fields the guest left blank. The checkout form shows these
 * under each field, and the server refuses the order with the first one.
 */
export function guestContactIssues(
  settings: GuestDetailsSettings,
  input: GuestContactInput
) {
  const issues: {
    path: 'customerPhone' | 'customerEmail'
    message: string
  }[] = []
  if (settings.guestPhoneMode === 'required' && !input.customerPhone) {
    issues.push({ path: 'customerPhone', message: 'Enter your phone number' })
  }
  if (settings.guestEmailMode === 'required' && !input.customerEmail) {
    issues.push({ path: 'customerEmail', message: 'Enter your email address' })
  }
  return issues
}

/**
 * The contact details to store for an order. A blank field, or one the
 * restaurant turned off, becomes null.
 */
export function guestContactValues(
  settings: GuestDetailsSettings,
  input: GuestContactInput
) {
  return {
    phone:
      settings.guestPhoneMode === 'off' ? null : input.customerPhone || null,
    email:
      settings.guestEmailMode === 'off' ? null : input.customerEmail || null
  }
}
