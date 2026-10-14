/**
 * Copy and tuning values for the demo data generator.
 *
 * Everything the generator writes as text lives here, so changing the flavour
 * of a sample dataset never means touching the generation logic. No dish names
 * appear: the generator orders whatever the restaurant's own menu holds.
 */

/** Calendar days a run covers, ending on today in the restaurant's zone. */
export const DEMO_DAYS = 30

/** Table sessions opened per day. Each carries one to three orders. */
export const DEMO_SESSIONS_PER_DAY = 4

/** Orders on one session, picked between these bounds. */
export const DEMO_MIN_ORDERS_PER_SESSION = 1
export const DEMO_MAX_ORDERS_PER_SESSION = 3

/** Lines on one order, picked between these bounds. */
export const DEMO_MIN_ORDER_LINES = 1
export const DEMO_MAX_ORDER_LINES = 4

/** Quantity on one order line, picked between these bounds. */
export const DEMO_MIN_LINE_QUANTITY = 1
export const DEMO_MAX_LINE_QUANTITY = 3

/** Sessions left open on today's date, one per free table. */
export const DEMO_LIVE_SESSIONS = 3

/** Share of orders placed from the QR menu rather than by staff. */
export const DEMO_QR_SHARE = 0.65

/** Share of guests who leave an optional checkout contact field blank. */
export const DEMO_SKIPPED_OPTIONAL_CONTACT_SHARE = 0.4

/**
 * Share of staff orders where staff took one of the restaurant's default
 * charges off, as they would for a guest who declined a service charge.
 */
export const DEMO_CHARGE_WAIVE_SHARE = 0.15

/** Share of orders on a closed session that ended up cancelled. */
export const DEMO_CANCELLED_SHARE = 0.12

/** Share of completed orders that a guest reviewed. */
export const DEMO_REVIEW_SHARE = 0.45

/** Share of order lines that carry an add-on when the item offers one. */
export const DEMO_ADD_ON_SHARE = 0.5

/** Service window in the restaurant's zone, as whole local hours. */
export const DEMO_FIRST_SERVICE_HOUR = 11
export const DEMO_LAST_SERVICE_HOUR = 21

export const DEMO_GUEST_NAMES = [
  'Aarav Mehta',
  'Priya Nair',
  'Rohan Kapoor',
  'Ananya Iyer',
  'Vikram Rao',
  'Sara Khan',
  'Daniel Okafor',
  'Emma Whitfield',
  'Liam Ferguson',
  'Chloe Dubois',
  'Marco Rossi',
  'Yuki Tanaka',
  'Noah Bergman',
  'Isabel Ortega',
  'Grace Lin',
  'Omar Haddad'
] as const

export const DEMO_CUSTOMER_NOTES = [
  'Less spice, please.',
  'Serve everything together.',
  'One plate to share.',
  'No onion or garlic.',
  'Bring the bill with the order.'
] as const

export const DEMO_CANCELLATION_REASONS = [
  'Guest left before the order was prepared.',
  'Item ran out in the kitchen.',
  'Duplicate order taken at the counter.',
  'Guest changed the order at the table.'
] as const

export const DEMO_INVOICE_VOID_REASONS = [
  'Wrong table billed. Reissued on the correct table.',
  'Guest details were incorrect on the bill.'
] as const

export const DEMO_PAYMENT_VOID_REASONS = [
  'Entered on the wrong invoice.',
  'Amount typed incorrectly at the counter.'
] as const

export const DEMO_REFUND_REASONS = [
  'Guest was charged for an item they did not receive.',
  'Card was charged twice at the counter.',
  'Goodwill refund after a long wait.'
] as const

export const DEMO_PAYMENT_NOTES = [
  'Settled at the counter.',
  'Split between two guests.',
  'Paid on the table.'
] as const

export const DEMO_REVIEW_COMMENTS = [
  'Food arrived hot and the portions were generous.',
  'Quick service and a friendly team.',
  'Everything tasted fresh. We will come back.',
  'Good value for the price.',
  'The order took a while, but it was worth the wait.',
  'Comfortable seating and calm music.',
  null,
  null
] as const

/** Payment methods a demo restaurant records, most common first. */
export const DEMO_PAYMENT_METHODS = [
  'cash',
  'card',
  'upi',
  'card',
  'bank_transfer',
  'cash',
  'other'
] as const

/**
 * How each demo invoice gets settled, listed in the proportion a run uses.
 *
 * - `paid`: one payment covering the total
 * - `split_paid`: two payments adding up to the total
 * - `partially_paid`: one payment for about half the total
 * - `unpaid`: no payment yet
 * - `partially_refunded`: paid in full, then part of it refunded
 * - `refunded`: paid in full, then refunded in full
 * - `voided_payment`: a payment recorded, then voided as a mistake
 * - `voided_invoice`: no payment, the invoice itself voided
 */
export const DEMO_INVOICE_OUTCOMES = [
  'paid',
  'paid',
  'paid',
  'paid',
  'paid',
  'split_paid',
  'split_paid',
  'partially_paid',
  'partially_paid',
  'unpaid',
  'unpaid',
  'partially_refunded',
  'refunded',
  'voided_payment',
  'voided_invoice'
] as const

export type DemoInvoiceOutcome = (typeof DEMO_INVOICE_OUTCOMES)[number]

/** Share of a payment that a partial refund returns. */
export const DEMO_PARTIAL_REFUND_SHARE = 0.3

/** Share of an invoice total that a partial payment covers. */
export const DEMO_PARTIAL_PAYMENT_SHARE = 0.5
