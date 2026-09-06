import 'server-only'

import { and, count, eq, inArray, isNull } from 'drizzle-orm'
import type { DbTx } from '~/db'
import {
  cartItemAddOnsTable,
  cartItemsTable,
  cartsTable,
  guestSessionsTable,
  invoiceOrdersTable,
  invoicesTable,
  menuItemsTable,
  orderReviewsTable,
  paymentRefundsTable,
  paymentsTable,
  restaurantsTable,
  restaurantTableSessionsTable,
  restaurantTablesTable,
  salesOrderItemAddOnsTable,
  salesOrderItemsTable,
  salesOrderItemTaxRatesTable,
  salesOrdersTable,
  subscriptionsTable,
  taxRatesTable,
  type salesOrderStatusEnum
} from '~/db/schema'
import { resolveAddOnSelection, type AddOnGroup } from '~/lib/add-ons'
import { calculate, type CalcItem } from '~/lib/calculation'
import { currencyDigits } from '~/lib/currency'
import { AppError, AppErrorCode } from '~/lib/errors'
import {
  createInvoiceFromOrders,
  recomputeInvoicePaymentCaches,
  type OrderForInvoice,
  type RestaurantSnapshot
} from '~/lib/invoices'
import { money, moneyGt, moneyString, roundMoney } from '~/lib/money'
import { activePlanAssignmentWhere } from '~/lib/plan-assignments'
import { resolveTimeZone, startOfDaysAgoInTimeZone } from '~/lib/timezone'
import {
  DEMO_ADD_ON_SHARE,
  DEMO_CANCELLATION_REASONS,
  DEMO_CANCELLED_SHARE,
  DEMO_CUSTOMER_NOTES,
  DEMO_DAYS,
  DEMO_FIRST_SERVICE_HOUR,
  DEMO_GUEST_NAMES,
  DEMO_INVOICE_OUTCOMES,
  DEMO_INVOICE_VOID_REASONS,
  DEMO_LAST_SERVICE_HOUR,
  DEMO_LIVE_SESSIONS,
  DEMO_MAX_LINE_QUANTITY,
  DEMO_MAX_ORDER_LINES,
  DEMO_MAX_ORDERS_PER_SESSION,
  DEMO_MIN_LINE_QUANTITY,
  DEMO_MIN_ORDER_LINES,
  DEMO_MIN_ORDERS_PER_SESSION,
  DEMO_PARTIAL_PAYMENT_SHARE,
  DEMO_PARTIAL_REFUND_SHARE,
  DEMO_PAYMENT_METHODS,
  DEMO_PAYMENT_NOTES,
  DEMO_PAYMENT_VOID_REASONS,
  DEMO_QR_SHARE,
  DEMO_REFUND_REASONS,
  DEMO_REVIEW_COMMENTS,
  DEMO_REVIEW_SHARE,
  DEMO_SESSIONS_PER_DAY,
  DEMO_WALK_IN_LABELS,
  type DemoInvoiceOutcome
} from './content'
import { createRandom, hashSeed, type Random } from './random'

/**
 * Sample data generator: one week of plausible trading for one restaurant.
 *
 * Everything it writes carries `isDemo`, so `deleteDemoData` can take it all
 * back out. Nothing else in the platform reads that flag: a demo order is an
 * ordinary order to the dashboard, the reports, and the quota counters.
 *
 * The generator only ever uses what the restaurant already has. It orders the
 * restaurant's own active menu items, picks add-ons only from the groups those
 * items offer, taxes a line only when the item carries a tax class, and skips
 * invoices, payments, and refunds when the plan has no invoicing. Add a feature
 * to the platform, then teach this file to exercise it.
 */

const MINUTE_MS = 60_000
const HOUR_MS = 3_600_000

type SalesOrderStatus = (typeof salesOrderStatusEnum.enumValues)[number]

/** Counts of the rows one run wrote, for the toast the owner sees. */
export type DemoDataSummary = {
  orders: number
  invoices: number
  payments: number
  refunds: number
  reviews: number
  liveSessions: number
}

type DemoMenuItem = {
  id: string
  name: string
  price: string
  isTaxable: boolean
  taxClassId: string | null
  category: { name: string } | null
  addOnGroups: AddOnGroup[]
}

type TaxRate = {
  name: string
  rate: string
  priority: number
  includedInPrice: boolean
}

type GenerationContext = {
  tx: DbTx
  random: Random
  now: Date
  actorUserId: string
  digits: number
  menuItems: DemoMenuItem[]
  ratesByTaxClassId: Map<string, TaxRate[]>
  restaurant: {
    id: string
    currencyCode: string
    taxRounding: 'line' | 'invoice'
    roundingMode: 'half_up' | 'down' | 'up'
  }
}

type OrderRequest = {
  sessionId: string
  tableId: string
  guestSessionId: string | null
  cartId: string | null
  source: 'qr' | 'staff'
  status: SalesOrderStatus
  customerName: string
  customerEmail: string | null
  customerPhone: string | null
  customerNotes: string | null
  createdAt: Date
}

/** An order as written, in the shape the invoice builder consumes. */
type DemoOrder = OrderForInvoice & {
  createdAt: Date
  guestSessionId: string | null
}

/**
 * Write one week of sample data for `restaurantId`.
 *
 * Runs entirely on the caller's transaction so the seed script and the settings
 * action share one code path. Each call appends another dataset; call
 * `deleteDemoData` first to replace rather than add.
 */
export async function generateDemoData(
  tx: DbTx,
  params: { restaurantId: string; actorUserId: string; now?: Date }
): Promise<DemoDataSummary> {
  const { restaurantId, actorUserId } = params
  const now = params.now ?? new Date()

  const restaurant = await tx.query.restaurantsTable.findFirst({
    where: eq(restaurantsTable.id, restaurantId),
    columns: {
      id: true,
      name: true,
      phone: true,
      email: true,
      gstin: true,
      pan: true,
      taxNumber: true,
      addressLine1: true,
      addressLine2: true,
      city: true,
      state: true,
      postalCode: true,
      country: true,
      currencyCode: true,
      taxRounding: true,
      roundingMode: true,
      timezone: true
    }
  })

  if (!restaurant) {
    throw new AppError(AppErrorCode.NOT_FOUND, 'Restaurant not found.')
  }

  const tables = await tx.query.restaurantTablesTable.findMany({
    where: and(
      eq(restaurantTablesTable.restaurantId, restaurantId),
      eq(restaurantTablesTable.isActive, true)
    ),
    columns: { id: true, name: true }
  })

  if (!tables.length) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      'Add at least one active table before you generate sample data.'
    )
  }

  const menuRows = await tx.query.menuItemsTable.findMany({
    where: and(
      eq(menuItemsTable.restaurantId, restaurantId),
      eq(menuItemsTable.status, 'active'),
      eq(menuItemsTable.isAvailable, true)
    ),
    columns: {
      id: true,
      name: true,
      price: true,
      isTaxable: true,
      taxClassId: true
    },
    with: {
      category: { columns: { name: true } },
      addOnGroups: {
        columns: {
          id: true,
          name: true,
          isRequired: true,
          minSelections: true,
          maxSelections: true
        },
        with: {
          addOns: {
            columns: { id: true, name: true, price: true, isAvailable: true }
          }
        }
      }
    }
  })

  if (!menuRows.length) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      'Publish at least one available menu item before you generate sample data.'
    )
  }

  const taxClassIds = Array.from(
    new Set(
      menuRows
        .filter(item => item.isTaxable && item.taxClassId)
        .map(item => item.taxClassId as string)
    )
  )

  const rateRows = taxClassIds.length
    ? await tx.query.taxRatesTable.findMany({
        where: inArray(taxRatesTable.taxClassId, taxClassIds),
        with: { taxClass: { columns: { includedInPrice: true } } }
      })
    : []

  const ratesByTaxClassId = new Map<string, TaxRate[]>()
  for (const row of rateRows) {
    const rates = ratesByTaxClassId.get(row.taxClassId) ?? []
    rates.push({
      name: row.name,
      rate: row.rate,
      priority: row.priority,
      includedInPrice: row.taxClass.includedInPrice
    })
    ratesByTaxClassId.set(row.taxClassId, rates)
  }

  // Invoicing is a plan feature. Without it a run stops at orders, which is
  // what the restaurant itself would see.
  const subscription = await tx.query.subscriptionsTable.findFirst({
    where: and(
      eq(subscriptionsTable.restaurantId, restaurantId),
      activePlanAssignmentWhere(now)
    ),
    with: { plan: { columns: { enableInvoicing: true } } }
  })
  const invoicingEnabled = subscription?.plan.enableInvoicing ?? false

  // Seed from the id plus the demo orders already written, so a first run is
  // reproducible and a second run on the same restaurant differs from it.
  const [existing] = await tx
    .select({ count: count() })
    .from(salesOrdersTable)
    .where(
      and(
        eq(salesOrdersTable.restaurantId, restaurantId),
        eq(salesOrdersTable.isDemo, true)
      )
    )
  const random = createRandom(hashSeed(restaurantId) + (existing?.count ?? 0))

  const context: GenerationContext = {
    tx,
    random,
    now,
    actorUserId,
    digits: currencyDigits(restaurant.currencyCode),
    menuItems: menuRows,
    ratesByTaxClassId,
    restaurant: {
      id: restaurant.id,
      currencyCode: restaurant.currencyCode,
      taxRounding: restaurant.taxRounding,
      roundingMode: restaurant.roundingMode
    }
  }

  const openTableIds = new Set(
    (
      await tx
        .select({ tableId: restaurantTableSessionsTable.tableId })
        .from(restaurantTableSessionsTable)
        .where(
          and(
            eq(restaurantTableSessionsTable.restaurantId, restaurantId),
            isNull(restaurantTableSessionsTable.endedAt)
          )
        )
    ).map(row => row.tableId)
  )
  const freeTables = tables.filter(table => !openTableIds.has(table.id))

  const timeZone = resolveTimeZone(restaurant.timezone)
  const days = Array.from({ length: DEMO_DAYS }, (_, index) =>
    startOfDaysAgoInTimeZone(now, timeZone, DEMO_DAYS - 1 - index)
  )

  const summary: DemoDataSummary = {
    orders: 0,
    invoices: 0,
    payments: 0,
    refunds: 0,
    reviews: 0,
    liveSessions: 0
  }

  const completed: DemoOrder[] = []

  for (const day of days) {
    for (let index = 0; index < DEMO_SESSIONS_PER_DAY; index++) {
      const table = random.pick(tables)
      const sitting = await runClosedSession(context, {
        table,
        startedAt: serviceInstant(day, random, now)
      })

      summary.orders += sitting.orders.length

      const billable = sitting.orders.filter(
        order => order.status === 'completed'
      )
      completed.push(...billable)
      if (!invoicingEnabled || !billable.length) continue

      const invoiced = await billSession(context, {
        restaurant,
        orders: billable,
        sessionId: sitting.sessionId,
        tableId: table.id,
        tableName: table.name
      })
      summary.invoices += 1
      summary.payments += invoiced.payments
      summary.refunds += invoiced.refunds
    }
  }

  summary.reviews += await reviewOrders(context, restaurantId, completed)

  for (const table of freeTables.slice(0, DEMO_LIVE_SESSIONS)) {
    const orders = await runLiveSession(context, { table })
    summary.orders += orders
    summary.liveSessions += 1
  }

  return summary
}

/** A plausible service instant on `day`, never later than a minute ago. */
function serviceInstant(day: Date, random: Random, now: Date): Date {
  const at =
    day.getTime() +
    random.int(DEMO_FIRST_SERVICE_HOUR, DEMO_LAST_SERVICE_HOUR) * HOUR_MS +
    random.int(0, 59) * MINUTE_MS
  const latest = Math.max(now.getTime() - MINUTE_MS, day.getTime())
  return new Date(Math.min(at, latest))
}

/** Guest details for one party. Staff-opened tables carry no guest record. */
function pickCustomer(random: Random, source: 'qr' | 'staff') {
  const name = random.pick(DEMO_GUEST_NAMES)
  const handle = name.toLowerCase().replace(/[^a-z]+/g, '.')
  return {
    name:
      source === 'qr' ? name : `${random.pick(DEMO_WALK_IN_LABELS)}: ${name}`,
    email: source === 'qr' ? `${handle}@example.com` : null,
    // A plain 10-digit number reads sensibly in every country the platform
    // supports and passes the phone validation the forms apply.
    phone: String(random.int(7_000_000_000, 9_999_999_999)),
    notes: random.chance(0.25) ? random.pick(DEMO_CUSTOMER_NOTES) : null
  }
}

/**
 * Open a table session, take its orders, then close it.
 *
 * Returns the session with every order written, so the caller can bill the
 * completed ones the way closing a table does.
 */
async function runClosedSession(
  context: GenerationContext,
  input: { table: { id: string; name: string }; startedAt: Date }
): Promise<{ sessionId: string; orders: DemoOrder[] }> {
  const { tx, random, now } = context
  const { table, startedAt } = input

  const source = random.chance(DEMO_QR_SHARE) ? 'qr' : 'staff'
  const customer = pickCustomer(random, source)

  // Plan the whole sitting first. The session is written with its end already
  // set, so a table that carries a real open session cannot collide with the
  // one-open-session-per-table index while this one is being filled.
  const placedAt = Array.from(
    {
      length: random.int(
        DEMO_MIN_ORDERS_PER_SESSION,
        DEMO_MAX_ORDERS_PER_SESSION
      )
    },
    (_, index) =>
      new Date(
        Math.min(
          startedAt.getTime() + index * random.int(10, 25) * MINUTE_MS,
          now.getTime() - MINUTE_MS
        )
      )
  )
  const endedAt = new Date(
    Math.min(
      placedAt[placedAt.length - 1]!.getTime() + random.int(15, 45) * MINUTE_MS,
      now.getTime()
    )
  )

  const guestSessionId =
    source === 'qr'
      ? await insertGuestSession(context, customer, startedAt)
      : null

  const [session] = await tx
    .insert(restaurantTableSessionsTable)
    .values({
      restaurantId: context.restaurant.id,
      tableId: table.id,
      guestSessionId,
      customerName: customer.name,
      customerEmail: customer.email,
      customerPhone: customer.phone,
      startedAt,
      endedAt,
      isDemo: true,
      createdAt: startedAt,
      updatedAt: endedAt
    })
    .returning({ id: restaurantTableSessionsTable.id })

  if (!session) {
    throw new AppError(
      AppErrorCode.INTERNAL,
      'Sample data could not open a table session.'
    )
  }

  const cartId = guestSessionId
    ? await insertCart(context, {
        tableId: table.id,
        guestSessionId,
        createdAt: startedAt
      })
    : null

  const orders: DemoOrder[] = []

  for (const createdAt of placedAt) {
    const order = await insertOrder(context, {
      sessionId: session.id,
      tableId: table.id,
      guestSessionId,
      cartId,
      source,
      status: random.chance(DEMO_CANCELLED_SHARE) ? 'cancelled' : 'completed',
      customerName: customer.name,
      customerEmail: customer.email,
      customerPhone: customer.phone,
      customerNotes: customer.notes,
      createdAt
    })
    if (order) orders.push(order)
  }

  return { sessionId: session.id, orders }
}

/** Open a session on a free table and leave it running with active orders. */
async function runLiveSession(
  context: GenerationContext,
  input: { table: { id: string; name: string } }
): Promise<number> {
  const { tx, random, now } = context
  const { table } = input

  const startedAt = new Date(now.getTime() - random.int(20, 90) * MINUTE_MS)
  const source = random.chance(DEMO_QR_SHARE) ? 'qr' : 'staff'
  const customer = pickCustomer(random, source)
  const guestSessionId =
    source === 'qr'
      ? await insertGuestSession(context, customer, startedAt)
      : null

  const [session] = await tx
    .insert(restaurantTableSessionsTable)
    .values({
      restaurantId: context.restaurant.id,
      tableId: table.id,
      guestSessionId,
      customerName: customer.name,
      customerEmail: customer.email,
      customerPhone: customer.phone,
      startedAt,
      isDemo: true,
      createdAt: startedAt,
      updatedAt: startedAt
    })
    .returning({ id: restaurantTableSessionsTable.id })

  if (!session) {
    throw new AppError(
      AppErrorCode.INTERNAL,
      'Sample data could not open a table session.'
    )
  }

  const cartId = guestSessionId
    ? await insertCart(context, {
        tableId: table.id,
        guestSessionId,
        createdAt: startedAt
      })
    : null

  // A live guest is still browsing: the cart holds what they have not sent yet.
  if (cartId) await fillCart(context, cartId)

  const statuses: SalesOrderStatus[] = ['pending', 'preparing', 'ready']
  let written = 0

  for (let index = 0; index < random.int(1, 2); index++) {
    const order = await insertOrder(context, {
      sessionId: session.id,
      tableId: table.id,
      guestSessionId,
      cartId,
      source,
      status: random.pick(statuses),
      customerName: customer.name,
      customerEmail: customer.email,
      customerPhone: customer.phone,
      customerNotes: customer.notes,
      createdAt: new Date(
        Math.min(
          startedAt.getTime() + index * random.int(5, 15) * MINUTE_MS,
          now.getTime() - MINUTE_MS
        )
      )
    })
    if (order) written++
  }

  return written
}

async function insertGuestSession(
  context: GenerationContext,
  customer: { name: string; email: string | null; phone: string },
  createdAt: Date
): Promise<string> {
  const [row] = await context.tx
    .insert(guestSessionsTable)
    .values({
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
      isDemo: true,
      createdAt,
      updatedAt: createdAt
    })
    .returning({ id: guestSessionsTable.id })

  if (!row) {
    throw new AppError(
      AppErrorCode.INTERNAL,
      'Sample data could not create a guest.'
    )
  }
  return row.id
}

async function insertCart(
  context: GenerationContext,
  input: { tableId: string; guestSessionId: string; createdAt: Date }
): Promise<string> {
  const [row] = await context.tx
    .insert(cartsTable)
    .values({
      restaurantId: context.restaurant.id,
      tableId: input.tableId,
      guestSessionId: input.guestSessionId,
      isDemo: true,
      createdAt: input.createdAt,
      updatedAt: input.createdAt
    })
    .returning({ id: cartsTable.id })

  if (!row) {
    throw new AppError(
      AppErrorCode.INTERNAL,
      'Sample data could not create a cart.'
    )
  }
  return row.id
}

/** Put one or two lines in a cart, with add-ons where the item offers them. */
async function fillCart(context: GenerationContext, cartId: string) {
  const { tx, random } = context

  for (const line of buildLines(context, random.int(1, 2))) {
    const [row] = await tx
      .insert(cartItemsTable)
      .values({
        cartId,
        menuItemId: line.item.id,
        quantity: line.quantity
      })
      .returning({ id: cartItemsTable.id })

    if (row && line.addOns.length) {
      await tx.insert(cartItemAddOnsTable).values(
        line.addOns.map(addOn => ({
          cartItemId: row.id,
          addOnId: addOn.addOnId
        }))
      )
    }
  }
}

type DemoLine = {
  item: DemoMenuItem
  quantity: number
  unitPrice: string
  addOns: { addOnId: string; name: string; price: string }[]
  taxRates: TaxRate[]
  inclusive: boolean
}

/**
 * Pick add-ons for one item: every required group gets a valid selection, and
 * optional groups are taken some of the time. An item with no add-on groups
 * simply gets none.
 */
function pickAddOnIds(groups: AddOnGroup[], random: Random): string[] {
  const selected: string[] = []

  for (const group of groups) {
    const options = group.addOns.filter(option => option.isAvailable)
    if (!options.length) continue

    const minimum = Math.max(group.isRequired ? 1 : 0, group.minSelections)
    const ceiling = Math.min(
      group.maxSelections ?? options.length,
      options.length
    )
    if (minimum > ceiling) continue

    const wanted = minimum
      ? random.int(minimum, ceiling)
      : random.chance(DEMO_ADD_ON_SHARE)
        ? random.int(1, Math.min(ceiling, 2))
        : 0
    if (!wanted) continue

    for (const option of random.sample(options, wanted))
      selected.push(option.id)
  }

  return selected
}

/** Build up to `count` order lines from the restaurant's own menu. */
function buildLines(context: GenerationContext, count: number): DemoLine[] {
  const { random, digits, menuItems, ratesByTaxClassId } = context
  const lines: DemoLine[] = []

  for (const item of random.sample(menuItems, count)) {
    const resolution = resolveAddOnSelection(
      item.addOnGroups,
      pickAddOnIds(item.addOnGroups, random),
      digits
    )
    // A mis-configured item (a required group with no usable option, or a
    // price below the currency scale) is skipped rather than half-ordered.
    if (!resolution.valid) continue

    const rates =
      item.isTaxable && item.taxClassId
        ? (ratesByTaxClassId.get(item.taxClassId) ?? [])
        : []

    lines.push({
      item,
      quantity: random.int(DEMO_MIN_LINE_QUANTITY, DEMO_MAX_LINE_QUANTITY),
      unitPrice: money(item.price).add(resolution.addOnPriceTotal).toString(),
      addOns: resolution.addOns.map(addOn => ({
        addOnId: addOn.addOnId,
        name: addOn.name,
        price: addOn.price
      })),
      taxRates: rates,
      inclusive: rates[0]?.includedInPrice ?? false
    })
  }

  return lines
}

/** Write one order with its lines, add-ons, and per-rate tax rows. */
async function insertOrder(
  context: GenerationContext,
  request: OrderRequest
): Promise<DemoOrder | null> {
  const { tx, random, restaurant, menuItems } = context

  const lines = buildLines(
    context,
    random.int(
      DEMO_MIN_ORDER_LINES,
      Math.min(DEMO_MAX_ORDER_LINES, menuItems.length)
    )
  )
  if (!lines.length) return null

  const calcItems: CalcItem[] = lines.map((line, index) => ({
    id: String(index),
    price: line.unitPrice,
    quantity: line.quantity,
    discounts: [],
    taxCalculationType: line.inclusive ? 'inclusive' : 'exclusive',
    taxRates: line.taxRates.map(rate => ({
      sortOrder: rate.priority,
      name: rate.name,
      rate: rate.rate,
      exemptionType: 'none' as const,
      exemptionValue: '0'
    }))
  }))

  const { overall, itemsWithTotal } = calculate(calcItems, {
    currencyCode: restaurant.currencyCode,
    taxRounding: restaurant.taxRounding,
    roundingMode: restaurant.roundingMode
  })

  const cancelled = request.status === 'cancelled'
  const [order] = await tx
    .insert(salesOrdersTable)
    .values({
      restaurantId: restaurant.id,
      tableId: request.tableId,
      sessionId: request.sessionId,
      cartId: request.cartId,
      guestSessionId: request.guestSessionId,
      status: request.status,
      source: request.source,
      cancelledAt: cancelled ? request.createdAt : null,
      cancelledByUserId: cancelled ? context.actorUserId : null,
      cancellationReason: cancelled
        ? random.pick(DEMO_CANCELLATION_REASONS)
        : null,
      customerName: request.customerName,
      customerEmail: request.customerEmail,
      customerPhone: request.customerPhone,
      customerNotes: request.customerNotes,
      currencyCode: restaurant.currencyCode,
      taxRounding: restaurant.taxRounding,
      roundingMode: restaurant.roundingMode,
      itemSubtotal: overall.item.subtotal,
      itemTotalDiscount: overall.item.totalDiscount,
      itemTotalTax: overall.item.totalTax,
      subTotal: overall.item.subtotal,
      totalDiscount: overall.item.totalDiscount,
      totalTax: overall.item.totalTax,
      total: overall.total,
      isDemo: true,
      createdAt: request.createdAt,
      updatedAt: request.createdAt
    })
    .returning({
      id: salesOrdersTable.id,
      orderNumber: salesOrdersTable.orderNumber
    })

  if (!order) {
    throw new AppError(
      AppErrorCode.INTERNAL,
      'Sample data could not create an order.'
    )
  }

  const itemRows = await tx
    .insert(salesOrderItemsTable)
    .values(
      lines.map((line, index) => ({
        salesOrderId: order.id,
        menuItemId: line.item.id,
        itemName: line.item.name,
        categoryName: line.item.category?.name ?? null,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        isTaxable: line.taxRates.length > 0,
        taxClassId: line.taxRates.length ? line.item.taxClassId : null,
        taxCalculationType: line.inclusive
          ? ('inclusive' as const)
          : ('exclusive' as const),
        subtotal: itemsWithTotal[index]!.subtotal,
        totalDiscount: itemsWithTotal[index]!.totalDiscount,
        totalTax: itemsWithTotal[index]!.totalTax,
        total: itemsWithTotal[index]!.total,
        createdAt: request.createdAt,
        updatedAt: request.createdAt
      }))
    )
    .returning({ id: salesOrderItemsTable.id })

  const addOnRows = lines.flatMap((line, index) =>
    line.addOns.map(addOn => ({
      salesOrderItemId: itemRows[index]!.id,
      addOnId: addOn.addOnId,
      addOnName: addOn.name,
      unitPrice: addOn.price,
      createdAt: request.createdAt,
      updatedAt: request.createdAt
    }))
  )
  if (addOnRows.length) {
    await tx.insert(salesOrderItemAddOnsTable).values(addOnRows)
  }

  const taxRows = itemsWithTotal.flatMap((line, index) =>
    line.taxComponents.map(component => ({
      ...component,
      salesOrderItemId: itemRows[index]!.id,
      createdAt: request.createdAt,
      updatedAt: request.createdAt
    }))
  )
  if (taxRows.length) {
    await tx.insert(salesOrderItemTaxRatesTable).values(taxRows)
  }

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: request.status,
    restaurantId: restaurant.id,
    currencyCode: restaurant.currencyCode,
    customerName: request.customerName,
    customerEmail: request.customerEmail,
    customerPhone: request.customerPhone,
    customerTaxNumber: null,
    customerNotes: request.customerNotes,
    total: overall.total,
    createdAt: request.createdAt,
    guestSessionId: request.guestSessionId,
    items: lines.map((line, index) => ({
      id: itemRows[index]!.id,
      menuItemId: line.item.id,
      itemName: line.item.name,
      categoryName: line.item.category?.name ?? null,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      isTaxable: line.taxRates.length > 0,
      taxClassId: line.taxRates.length ? line.item.taxClassId : null,
      taxCalculationType: line.inclusive ? 'inclusive' : 'exclusive',
      addOns: line.addOns.map(addOn => ({
        addOnId: addOn.addOnId,
        addOnName: addOn.name,
        unitPrice: addOn.price
      })),
      discounts: [],
      taxRates: line.taxRates.map(rate => ({
        sortOrder: rate.priority,
        name: rate.name,
        rate: rate.rate,
        exemptionType: 'none' as const,
        exemptionValue: '0'
      }))
    }))
  }
}

/**
 * Invoice a closed session's completed orders, then settle the invoice the way
 * one of the outcomes in the content registry says.
 */
async function billSession(
  context: GenerationContext,
  input: {
    restaurant: RestaurantSnapshot
    orders: DemoOrder[]
    sessionId: string
    tableId: string
    tableName: string
  }
): Promise<{ payments: number; refunds: number }> {
  const { tx, random, digits } = context
  const { orders } = input
  const issuedAt = new Date(
    Math.min(
      orders[orders.length - 1]!.createdAt.getTime() + 20 * MINUTE_MS,
      context.now.getTime()
    )
  )

  const invoice = await createInvoiceFromOrders(tx, {
    restaurantId: context.restaurant.id,
    restaurant: input.restaurant,
    orders,
    customer: {
      customerName: orders[0]!.customerName,
      customerEmail: orders[0]!.customerEmail,
      customerPhone: orders[0]!.customerPhone,
      customerNotes: orders[0]!.customerNotes
    },
    sessionId: input.sessionId,
    tableId: input.tableId,
    tableName: input.tableName,
    issuedByUserId: context.actorUserId,
    issuedAt,
    isDemo: true
  })

  const outcome: DemoInvoiceOutcome = moneyGt(invoice.total, 0, digits)
    ? random.pick(DEMO_INVOICE_OUTCOMES)
    : 'unpaid'

  return settleInvoice(context, { invoice, outcome, issuedAt })
}

async function settleInvoice(
  context: GenerationContext,
  input: {
    invoice: { id: string; total: string; currencyCode: string }
    outcome: DemoInvoiceOutcome
    issuedAt: Date
  }
): Promise<{ payments: number; refunds: number }> {
  const { tx, random, digits, actorUserId } = context
  const { invoice, outcome, issuedAt } = input

  const receivedAt = new Date(
    Math.min(
      issuedAt.getTime() + random.int(1, 30) * MINUTE_MS,
      context.now.getTime()
    )
  )
  const total = money(invoice.total)
  let payments = 0
  let refunds = 0

  const recordPayment = async (
    amount: string,
    status: 'completed' | 'voided'
  ) => {
    const [row] = await tx
      .insert(paymentsTable)
      .values({
        restaurantId: context.restaurant.id,
        invoiceId: invoice.id,
        status,
        method: random.pick(DEMO_PAYMENT_METHODS),
        paymentReference: `REF-${random.int(100_000, 999_999)}`,
        currencyCode: invoice.currencyCode,
        amount,
        refundedAmount: moneyString(0, digits),
        receivedAt,
        recordedByUserId: actorUserId,
        notes: random.chance(0.3) ? random.pick(DEMO_PAYMENT_NOTES) : null,
        voidedAt: status === 'voided' ? receivedAt : null,
        voidedByUserId: status === 'voided' ? actorUserId : null,
        voidReason:
          status === 'voided' ? random.pick(DEMO_PAYMENT_VOID_REASONS) : null,
        isDemo: true,
        createdAt: receivedAt,
        updatedAt: receivedAt
      })
      .returning({ id: paymentsTable.id })

    if (!row) {
      throw new AppError(
        AppErrorCode.INTERNAL,
        'Sample data could not record a payment.'
      )
    }
    payments++
    return row.id
  }

  const recordRefund = async (paymentId: string, amount: string) => {
    const refundedAt = new Date(
      Math.min(
        receivedAt.getTime() + random.int(1, 48) * 60 * MINUTE_MS,
        context.now.getTime()
      )
    )
    await tx.insert(paymentRefundsTable).values({
      paymentId,
      method: random.pick(DEMO_PAYMENT_METHODS),
      paymentReference: `RFD-${random.int(100_000, 999_999)}`,
      currencyCode: invoice.currencyCode,
      amount,
      reason: random.pick(DEMO_REFUND_REASONS),
      refundedAt,
      recordedByUserId: actorUserId,
      isDemo: true,
      createdAt: refundedAt,
      updatedAt: refundedAt
    })
    refunds++
  }

  switch (outcome) {
    case 'paid': {
      await recordPayment(moneyString(total, digits), 'completed')
      break
    }
    case 'split_paid': {
      const first = roundMoney(
        total.div(2),
        digits,
        context.restaurant.roundingMode
      )
      await recordPayment(moneyString(first, digits), 'completed')
      const second = total.sub(first)
      if (moneyGt(second, 0, digits)) {
        await recordPayment(moneyString(second, digits), 'completed')
      }
      break
    }
    case 'partially_paid': {
      const part = roundMoney(
        total.mul(DEMO_PARTIAL_PAYMENT_SHARE),
        digits,
        context.restaurant.roundingMode
      )
      if (moneyGt(part, 0, digits)) {
        await recordPayment(moneyString(part, digits), 'completed')
      }
      break
    }
    case 'partially_refunded': {
      const paymentId = await recordPayment(
        moneyString(total, digits),
        'completed'
      )
      const refunded = roundMoney(
        total.mul(DEMO_PARTIAL_REFUND_SHARE),
        digits,
        context.restaurant.roundingMode
      )
      if (moneyGt(refunded, 0, digits)) {
        await recordRefund(paymentId, moneyString(refunded, digits))
        await tx
          .update(paymentsTable)
          .set({
            refundedAmount: moneyString(refunded, digits),
            status: 'partially_refunded'
          })
          .where(eq(paymentsTable.id, paymentId))
      }
      break
    }
    case 'refunded': {
      const paymentId = await recordPayment(
        moneyString(total, digits),
        'completed'
      )
      await recordRefund(paymentId, moneyString(total, digits))
      await tx
        .update(paymentsTable)
        .set({
          refundedAmount: moneyString(total, digits),
          status: 'refunded'
        })
        .where(eq(paymentsTable.id, paymentId))
      break
    }
    case 'voided_payment': {
      await recordPayment(moneyString(total, digits), 'voided')
      break
    }
    case 'unpaid':
    case 'voided_invoice':
      break
  }

  const caches = await recomputeInvoicePaymentCaches(
    tx,
    invoice.id,
    invoice.total,
    invoice.currencyCode
  )

  await tx
    .update(invoicesTable)
    .set({
      amountPaid: caches.amountPaid,
      amountRefunded: caches.amountRefunded,
      settlementStatus: caches.settlementStatus,
      refundStatus: caches.refundStatus
    })
    .where(eq(invoicesTable.id, invoice.id))

  // A voided invoice releases its orders, which is how a restaurant corrects a
  // bill. Only the outcome without payments takes this branch, so the
  // "settle payments first" rule holds.
  if (outcome === 'voided_invoice') {
    const voidedAt = new Date(
      Math.min(issuedAt.getTime() + 60 * MINUTE_MS, context.now.getTime())
    )
    await tx
      .update(invoicesTable)
      .set({
        status: 'voided',
        voidedAt,
        voidedByUserId: actorUserId,
        voidReason: random.pick(DEMO_INVOICE_VOID_REASONS),
        settlementStatus: 'unpaid',
        updatedAt: voidedAt
      })
      .where(eq(invoicesTable.id, invoice.id))

    await tx
      .update(invoiceOrdersTable)
      .set({ releasedAt: voidedAt })
      .where(
        and(
          eq(invoiceOrdersTable.invoiceId, invoice.id),
          isNull(invoiceOrdersTable.releasedAt)
        )
      )
  }

  return { payments, refunds }
}

/** Leave guest reviews on some of the completed orders this run wrote. */
async function reviewOrders(
  context: GenerationContext,
  restaurantId: string,
  orders: DemoOrder[]
): Promise<number> {
  const { tx, random } = context

  const rows = orders
    .filter(() => random.chance(DEMO_REVIEW_SHARE))
    .map(order => {
      const createdAt = new Date(
        Math.min(
          order.createdAt.getTime() + random.int(30, 180) * MINUTE_MS,
          context.now.getTime()
        )
      )
      return {
        salesOrderId: order.id,
        restaurantId,
        guestSessionId: order.guestSessionId,
        // Weighted to the top of the scale, the way real ratings sit.
        rating: random.chance(0.7) ? random.int(4, 5) : random.int(3, 4),
        comment: random.pick(DEMO_REVIEW_COMMENTS),
        isDemo: true,
        createdAt,
        updatedAt: createdAt
      }
    })

  if (!rows.length) return 0

  await tx.insert(orderReviewsTable).values(rows)
  return rows.length
}
