/**
 * Throwaway DB fixtures + auth helpers for Bun tests.
 *
 *   const fx = new Fixtures()
 *   afterEach(() => fx.cleanup())
 *   const ws = await fx.workspace({ plan: 'pro' })
 *   await asUser(ws.owner, () => someAction(...))
 */
import { createId } from '@paralleldrive/cuid2'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { db } from '~/db'
import {
  fileUploadsTable,
  invoicesTable,
  menuCategoriesTable,
  menuItemAddOnGroupsTable,
  menuItemAddOnsTable,
  menuItemsTable,
  plansTable,
  restaurantsTable,
  restaurantTableSessionsTable,
  restaurantTablesTable,
  restaurantUsersTable,
  salesOrderItemsTable,
  salesOrdersTable,
  subscriptionsTable,
  supportTicketsTable,
  usersTable
} from '~/db/schema'
import type { GuestFieldMode } from '~/lib/guest-details'
import type { RestaurantRole } from '~/lib/rbac'
import { deleteFile, isR2Configured } from '~/lib/storage'
import {
  clearTestCookies,
  runWithAuthSession,
  runWithCookies
} from '../setup/preload'

/**
 * Remove file_uploads rows for the given filter. Best-effort R2 object delete
 * first when storage is configured; the database rows are always removed so the
 * restaurant `restrict` FK cannot block fixture cleanup.
 */
async function cleanupFileUploads(
  where: ReturnType<typeof inArray>
): Promise<void> {
  const rows = await db
    .select({ key: fileUploadsTable.key })
    .from(fileUploadsTable)
    .where(where)

  if (!rows.length) return

  if (isR2Configured()) {
    for (const row of rows) {
      // May throw when the object was never uploaded (presign-only tests).
      // deleteFile also removes the row on success; the bulk delete below
      // covers failures and keeps cleanup independent of that side effect.
      await deleteFile(row.key).catch(() => {})
    }
  }

  await db.delete(fileUploadsTable).where(where)
}

type User = typeof usersTable.$inferSelect
type Plan = typeof plansTable.$inferSelect
type Restaurant = typeof restaurantsTable.$inferSelect
type PlanTier = 'essentials' | 'pro' | 'ultimate'

const uid = () =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`

const PLAN_FEATURES: Record<
  PlanTier,
  Pick<
    typeof plansTable.$inferInsert,
    | 'maxTables'
    | 'maxMenuItems'
    | 'maxStaffUsers'
    | 'maxOrdersPerMonth'
    | 'maxStorageMb'
    | 'enableTheme'
    | 'enableOrdering'
    | 'enableInvoicing'
    | 'enablePayments'
    | 'enableAiTools'
  >
> = {
  essentials: {
    maxTables: 20,
    maxMenuItems: 100,
    maxStaffUsers: 5,
    maxOrdersPerMonth: 0,
    maxStorageMb: 100,
    enableTheme: false,
    enableOrdering: false,
    enableInvoicing: false,
    enablePayments: false,
    enableAiTools: false
  },
  pro: {
    maxTables: 50,
    maxMenuItems: 200,
    maxStaffUsers: 20,
    maxOrdersPerMonth: 10000,
    maxStorageMb: 500,
    enableTheme: true,
    enableOrdering: true,
    enableInvoicing: true,
    enablePayments: true,
    enableAiTools: true
  },
  ultimate: {
    maxTables: 100,
    maxMenuItems: 500,
    maxStaffUsers: 50,
    maxOrdersPerMonth: 100000,
    maxStorageMb: 2000,
    enableTheme: true,
    enableOrdering: true,
    enableInvoicing: true,
    enablePayments: true,
    enableAiTools: true
  }
}

export class Fixtures {
  private userIds: string[] = []
  private restaurantIds: string[] = []
  private planIds: string[] = []

  private async createUser(
    overrides: { name?: string; email?: string; role?: string | null } = {}
  ): Promise<User> {
    const s = uid()
    const [row] = await db
      .insert(usersTable)
      .values({
        id: `user_${createId()}`,
        name: overrides.name ?? `Test User ${s}`,
        email: overrides.email ?? `test+${s}@example.com`,
        emailVerified: true,
        role: overrides.role ?? 'user'
      })
      .returning()
    if (!row) throw new Error('Failed to create test user')
    this.userIds.push(row.id)
    return row
  }

  private async createPlan(tier: PlanTier): Promise<Plan> {
    const s = uid()
    const [row] = await db
      .insert(plansTable)
      .values({
        id: `plan_${createId()}`,
        name: `Test ${tier} ${s}`,
        code: `test_${tier}_${s}`,
        description: `Test ${tier} plan`,
        hidden: true,
        isActive: true,
        ...PLAN_FEATURES[tier]
      })
      .returning()
    if (!row) throw new Error(`Failed to create plan (${tier})`)
    this.planIds.push(row.id)
    return row
  }

  /** Plan + restaurant + owner/admin/staff + active subscription. */
  async workspace(
    options: {
      plan?: PlanTier
      restaurant?: Partial<typeof restaurantsTable.$inferInsert>
    } = {}
  ) {
    const plan = await this.createPlan(options.plan ?? 'ultimate')
    const owner = await this.createUser({ name: 'Test Owner' })
    const admin = await this.createUser({ name: 'Test Admin' })
    const staff = await this.createUser({ name: 'Test Staff' })

    const s = uid()
    const [restaurant] = await db
      .insert(restaurantsTable)
      .values({
        id: `restaurant_${createId()}`,
        name: `Test Restaurant ${s}`,
        slug: `test-rest-${s}`,
        email: `rest+${s}@example.com`,
        addressLine1: '123 Test Street',
        city: 'Mumbai',
        state: 'MH',
        postalCode: '400001',
        country: 'IN',
        currencyCode: 'INR',
        timezone: 'Asia/Kolkata',
        gstin: '27AABCU9603R1ZM',
        pan: 'AABCU9603R',
        enableOrdering: false,
        enablePayment: false,
        ...options.restaurant,
        ownerId: owner.id
      })
      .returning()
    if (!restaurant) throw new Error('Failed to create test restaurant')
    this.restaurantIds.push(restaurant.id)

    await db.insert(restaurantUsersTable).values([
      { restaurantId: restaurant.id, userId: owner.id, role: 'owner' },
      { restaurantId: restaurant.id, userId: admin.id, role: 'admin' },
      { restaurantId: restaurant.id, userId: staff.id, role: 'staff' }
    ])

    await db.insert(subscriptionsTable).values({
      restaurantId: restaurant.id,
      planId: plan.id,
      startedAt: new Date(),
      endsAt: null
    })

    return { restaurant, plan, owner, admin, staff }
  }

  /** Add an extra admin/staff member to an existing restaurant. */
  async addMember(
    restaurantId: string,
    role: Exclude<RestaurantRole, 'owner'>,
    overrides?: { name?: string }
  ): Promise<User> {
    const user = await this.createUser({
      name: overrides?.name ?? `Test ${role}`
    })
    await db.insert(restaurantUsersTable).values({
      restaurantId,
      userId: user.id,
      role
    })
    return user
  }

  /**
   * Platform user for admin-panel tests (`admin` | `superadmin`).
   * Not attached to any restaurant unless you also call `addMember`.
   */
  async platformUser(
    role: 'admin' | 'superadmin',
    overrides?: { name?: string; email?: string }
  ): Promise<User> {
    return this.createUser({
      name: overrides?.name ?? `Platform ${role}`,
      email: overrides?.email,
      role
    })
  }

  /**
   * Minimal ops stack for order/invoice tests: table, open session, category,
   * active menu item. Restaurant cascade cleans these up.
   */
  async ops(
    restaurant: Restaurant,
    options: { menuPrice?: string; itemName?: string } = {}
  ) {
    const s = uid()
    const price = options.menuPrice ?? '100.00'

    const [table] = await db
      .insert(restaurantTablesTable)
      .values({
        id: `restaurant_table_${createId()}`,
        restaurantId: restaurant.id,
        name: `T-${s.slice(-4)}`,
        capacity: 4,
        slug: `t-${s}`,
        isActive: true
      })
      .returning()
    if (!table) throw new Error('Failed to create table')

    const [session] = await db
      .insert(restaurantTableSessionsTable)
      .values({
        id: `restaurant_table_session_${createId()}`,
        restaurantId: restaurant.id,
        tableId: table.id,
        customerName: ''
      })
      .returning()
    if (!session) throw new Error('Failed to create session')

    const [category] = await db
      .insert(menuCategoriesTable)
      .values({
        id: `menu_category_${createId()}`,
        restaurantId: restaurant.id,
        name: `Cat ${s}`,
        sortOrder: 0
      })
      .returning()
    if (!category) throw new Error('Failed to create category')

    const [menuItem] = await db
      .insert(menuItemsTable)
      .values({
        id: `menu_item_${createId()}`,
        restaurantId: restaurant.id,
        categoryId: category.id,
        name: options.itemName ?? `Item ${s}`,
        status: 'active',
        type: 'veg',
        price,
        isAvailable: true,
        isTaxable: false,
        sortOrder: 0
      })
      .returning()
    if (!menuItem) throw new Error('Failed to create menu item')

    return { table, session, category, menuItem }
  }

  /**
   * Attach add-on groups + options to a menu item. Cascades with the restaurant.
   * Returns groups with nested options so tests can pass option ids into cart actions.
   */
  async addOnGroups(
    menuItemId: string,
    groups: {
      name: string
      isRequired?: boolean
      minSelections?: number
      maxSelections?: number | null
      sortOrder?: number
      options: {
        name: string
        price: string
        isAvailable?: boolean
        sortOrder?: number
      }[]
    }[]
  ) {
    const created: {
      id: string
      name: string
      isRequired: boolean
      minSelections: number
      maxSelections: number | null
      options: {
        id: string
        name: string
        price: string
        isAvailable: boolean
      }[]
    }[] = []

    for (let gi = 0; gi < groups.length; gi++) {
      const group = groups[gi]!
      const [groupRow] = await db
        .insert(menuItemAddOnGroupsTable)
        .values({
          id: `menu_item_add_on_group_${createId()}`,
          menuItemId,
          name: group.name,
          isRequired: group.isRequired ?? false,
          minSelections: group.minSelections ?? 0,
          maxSelections: group.maxSelections ?? null,
          sortOrder: group.sortOrder ?? gi
        })
        .returning()
      if (!groupRow) throw new Error('Failed to create add-on group')

      const options: {
        id: string
        name: string
        price: string
        isAvailable: boolean
      }[] = []

      for (let oi = 0; oi < group.options.length; oi++) {
        const option = group.options[oi]!
        const [optionRow] = await db
          .insert(menuItemAddOnsTable)
          .values({
            id: `menu_item_add_on_${createId()}`,
            groupId: groupRow.id,
            name: option.name,
            price: option.price,
            isAvailable: option.isAvailable ?? true,
            sortOrder: option.sortOrder ?? oi
          })
          .returning()
        if (!optionRow) throw new Error('Failed to create add-on option')
        options.push({
          id: optionRow.id,
          name: optionRow.name,
          price: optionRow.price,
          isAvailable: optionRow.isAvailable
        })
      }

      created.push({
        id: groupRow.id,
        name: groupRow.name,
        isRequired: groupRow.isRequired,
        minSelections: groupRow.minSelections,
        maxSelections: groupRow.maxSelections,
        options
      })
    }

    return created
  }

  /**
   * Table and session to hang a seeded order off. Every order is placed at a
   * table inside a session, so reuse the restaurant's open session when one
   * exists (`fx.ops` leaves one) and mint a table plus session otherwise.
   */
  private async orderPlacement(restaurant: Restaurant) {
    const open = await db.query.restaurantTableSessionsTable.findFirst({
      where: and(
        eq(restaurantTableSessionsTable.restaurantId, restaurant.id),
        isNull(restaurantTableSessionsTable.endedAt)
      ),
      columns: { id: true, tableId: true }
    })
    if (open) return { tableId: open.tableId, sessionId: open.id }

    const s = uid()
    const [table] = await db
      .insert(restaurantTablesTable)
      .values({
        id: `restaurant_table_${createId()}`,
        restaurantId: restaurant.id,
        name: `T-${s.slice(-4)}`,
        capacity: 4,
        slug: `t-${s}`
      })
      .returning({ id: restaurantTablesTable.id })
    if (!table) throw new Error('Failed to create table')

    const [session] = await db
      .insert(restaurantTableSessionsTable)
      .values({
        id: `restaurant_table_session_${createId()}`,
        restaurantId: restaurant.id,
        tableId: table.id,
        customerName: ''
      })
      .returning({ id: restaurantTableSessionsTable.id })
    if (!session) throw new Error('Failed to create session')

    return { tableId: table.id, sessionId: session.id }
  }

  /**
   * Insert a sales order + one line item (order number filled by DB trigger).
   * Defaults to completed so it is invoice-ready.
   */
  async seedOrder(
    restaurant: Restaurant,
    options: {
      menuItem: {
        id: string
        name: string
        price: string
        categoryName?: string | null
      }
      tableId?: string
      sessionId?: string
      status?: 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'
      source?: 'qr' | 'staff'
      customerName?: string
      customerPhone?: string | null
      customerEmail?: string | null
      total?: string
      currencyCode?: string
      isDemo?: boolean
    }
  ) {
    const total = options.total ?? options.menuItem.price
    const placement =
      options.tableId && options.sessionId
        ? { tableId: options.tableId, sessionId: options.sessionId }
        : await this.orderPlacement(restaurant)

    // Stamp from JS Date so bun:test setSystemTime is honoured. Postgres NOW()
    // ignores the mock and would place the row outside a pinned dashboard range.
    const placedAt = new Date()
    const [order] = await db
      .insert(salesOrdersTable)
      .values({
        restaurantId: restaurant.id,
        tableId: placement.tableId,
        sessionId: placement.sessionId,
        status: options.status ?? 'completed',
        source: options.source ?? 'qr',
        customerName: options.customerName ?? 'Test Guest',
        customerPhone: options.customerPhone ?? null,
        customerEmail: options.customerEmail ?? null,
        currencyCode: options.currencyCode ?? restaurant.currencyCode,
        itemSubtotal: total,
        itemTotalDiscount: '0',
        itemTotalTax: '0',
        subTotal: total,
        totalDiscount: '0',
        totalTax: '0',
        total,
        isDemo: options.isDemo ?? false,
        createdAt: placedAt,
        updatedAt: placedAt
      })
      .returning()
    if (!order) throw new Error('Failed to create order')

    await db.insert(salesOrderItemsTable).values({
      salesOrderId: order.id,
      menuItemId: options.menuItem.id,
      itemName: options.menuItem.name,
      categoryName: options.menuItem.categoryName ?? null,
      quantity: 1,
      unitPrice: options.menuItem.price,
      isTaxable: false,
      taxCalculationType: 'exclusive',
      subtotal: total,
      totalDiscount: '0',
      totalTax: '0',
      total
    })

    return order
  }

  /** Track an externally created restaurant for cleanup. */
  trackRestaurant(id: string) {
    this.restaurantIds.push(id)
  }

  /** Stop tracking a restaurant (e.g. after successful deleteRestaurantAction). */
  untrackRestaurant(id: string) {
    this.restaurantIds = this.restaurantIds.filter(r => r !== id)
  }

  /** Track an externally created plan for cleanup. */
  trackPlan(id: string) {
    this.planIds.push(id)
  }

  async cleanup() {
    clearTestCookies()
    if (this.restaurantIds.length) {
      await cleanupFileUploads(
        inArray(fileUploadsTable.restaurantId, this.restaurantIds)
      )
      await db
        .delete(salesOrdersTable)
        .where(inArray(salesOrdersTable.restaurantId, this.restaurantIds))
      await db
        .delete(invoicesTable)
        .where(inArray(invoicesTable.restaurantId, this.restaurantIds))
      await db
        .delete(restaurantsTable)
        .where(inArray(restaurantsTable.id, this.restaurantIds))
      this.restaurantIds = []
    }
    if (this.userIds.length) {
      await db
        .delete(supportTicketsTable)
        .where(inArray(supportTicketsTable.userId, this.userIds))
      await cleanupFileUploads(
        inArray(fileUploadsTable.uploadedBy, this.userIds)
      )
      await db.delete(usersTable).where(inArray(usersTable.id, this.userIds))
      this.userIds = []
    }
    if (this.planIds.length) {
      await db.delete(plansTable).where(inArray(plansTable.id, this.planIds))
      this.planIds = []
    }
  }

  /**
   * Override plan feature/quota fields on an existing throwaway plan
   * (e.g. maxOrdersPerMonth for quota tests).
   */
  async updatePlan(
    planId: string,
    patch: Partial<typeof plansTable.$inferInsert>
  ) {
    const [row] = await db
      .update(plansTable)
      .set(patch)
      .where(eq(plansTable.id, planId))
      .returning()
    return row
  }
}

/** Run `fn` with getAuthSession() returning this user. */
export function asUser<T>(user: User, fn: () => Promise<T>): Promise<T> {
  const isSuperAdmin = user.role === 'superadmin'
  const isAdmin = user.role === 'admin' || isSuperAdmin
  return runWithAuthSession(
    {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role
      },
      session: { id: `test_session_${user.id}`, userId: user.id },
      isAdmin,
      isSuperAdmin
    },
    fn
  )
}

/**
 * Run `fn` logged out with an isolated cookie jar (guest cart / public menu).
 * Nested `asAnonymous` calls reuse the same jar so multi-step checkout works:
 *
 *   await asAnonymous(async () => {
 *     await addToCart(...)
 *     await createOrderAction(...)
 *   })
 */
export function asAnonymous<T>(fn: () => Promise<T>): Promise<T> {
  return runWithCookies(() => runWithAuthSession(null, fn))
}

export async function getRestaurantById(id: string) {
  return db.query.restaurantsTable.findFirst({
    where: eq(restaurantsTable.id, id)
  })
}

/** Membership row for a user in a restaurant (for changeRole/removeMember). */
export async function getMembership(restaurantId: string, userId: string) {
  return db.query.restaurantUsersTable.findFirst({
    where: and(
      eq(restaurantUsersTable.restaurantId, restaurantId),
      eq(restaurantUsersTable.userId, userId)
    )
  })
}

/** Valid updateRestaurantSettings payload from a restaurant row + overrides. */
export function restaurantSettingsInput(
  restaurant: Restaurant,
  patch: Partial<{
    name: string
    slug: string
    phone: string
    email: string
    addressLine1: string
    addressLine2: string
    city: string
    state: string
    postalCode: string
    timezone: string
    gstin: string
    pan: string
    taxNumber: string
    taxRounding: 'line' | 'invoice'
    roundingMode: 'half_up' | 'down' | 'up'
    billingEmail: string
    logoUrl: string
    enableOrdering: boolean
    enablePayment: boolean
    guestPhoneMode: GuestFieldMode
    guestEmailMode: GuestFieldMode
    confirmSlugChange: boolean
  }> = {}
) {
  return {
    id: restaurant.id,
    name: restaurant.name,
    slug: restaurant.slug,
    phone: restaurant.phone ?? '9876543210',
    email: restaurant.email ?? 'rest@example.com',
    addressLine1: restaurant.addressLine1,
    addressLine2: restaurant.addressLine2 ?? '',
    city: restaurant.city,
    state: restaurant.state ?? '',
    postalCode: restaurant.postalCode,
    timezone: restaurant.timezone,
    gstin: restaurant.gstin ?? '',
    pan: restaurant.pan ?? '',
    taxNumber: restaurant.taxNumber ?? '',
    taxRounding: restaurant.taxRounding,
    roundingMode: restaurant.roundingMode,
    billingEmail: '',
    logoUrl: '',
    enableOrdering: restaurant.enableOrdering,
    enablePayment: restaurant.enablePayment,
    guestPhoneMode: restaurant.guestPhoneMode,
    guestEmailMode: restaurant.guestEmailMode,
    ...patch
  }
}
