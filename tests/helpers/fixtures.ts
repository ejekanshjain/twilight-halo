/**
 * Throwaway DB fixtures + auth helpers for Bun tests.
 *
 *   const fx = new Fixtures()
 *   afterEach(() => fx.cleanup())
 *   const ws = await fx.workspace({ plan: 'pro' })
 *   await asUser(ws.owner, () => someAction(...))
 */
import { createId } from '@paralleldrive/cuid2'
import { eq, inArray } from 'drizzle-orm'
import { db } from '~/db'
import {
  plansTable,
  restaurantsTable,
  restaurantUsersTable,
  subscriptionsTable,
  usersTable
} from '~/db/schema'
import type { RestaurantRole } from '~/lib/rbac'
import { runWithAuthSession } from '../setup/preload'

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
    | 'enableTheme'
    | 'enableOrdering'
    | 'enableInvoicing'
    | 'enablePayments'
    | 'enableEmailIntegration'
  >
> = {
  essentials: {
    maxTables: 20,
    maxMenuItems: 100,
    maxStaffUsers: 5,
    maxOrdersPerMonth: 0,
    enableTheme: false,
    enableOrdering: false,
    enableInvoicing: false,
    enablePayments: false,
    enableEmailIntegration: false
  },
  pro: {
    maxTables: 50,
    maxMenuItems: 200,
    maxStaffUsers: 20,
    maxOrdersPerMonth: 10000,
    enableTheme: true,
    enableOrdering: true,
    enableInvoicing: true,
    enablePayments: true,
    enableEmailIntegration: false
  },
  ultimate: {
    maxTables: 100,
    maxMenuItems: 500,
    maxStaffUsers: 50,
    maxOrdersPerMonth: 100000,
    enableTheme: true,
    enableOrdering: true,
    enableInvoicing: true,
    enablePayments: true,
    enableEmailIntegration: true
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
        country: 'India',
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

  async cleanup() {
    if (this.restaurantIds.length) {
      await db
        .delete(restaurantsTable)
        .where(inArray(restaurantsTable.id, this.restaurantIds))
      this.restaurantIds = []
    }
    if (this.userIds.length) {
      await db.delete(usersTable).where(inArray(usersTable.id, this.userIds))
      this.userIds = []
    }
    if (this.planIds.length) {
      await db.delete(plansTable).where(inArray(plansTable.id, this.planIds))
      this.planIds = []
    }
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

/** Run `fn` with getAuthSession() returning null (logged out). */
export function asAnonymous<T>(fn: () => Promise<T>): Promise<T> {
  return runWithAuthSession(null, fn)
}

export async function getRestaurantById(id: string) {
  return db.query.restaurantsTable.findFirst({
    where: eq(restaurantsTable.id, id)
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
    country: 'India' | 'USA'
    currencyCode: 'INR' | 'USD'
    timezone: string
    gstin: string
    pan: string
    billingEmail: string
    logoUrl: string
    enableOrdering: boolean
    enablePayment: boolean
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
    country: (restaurant.country === 'USA' ? 'USA' : 'India') as
      'India' | 'USA',
    currencyCode: (restaurant.currencyCode === 'USD' ? 'USD' : 'INR') as
      'INR' | 'USD',
    timezone: restaurant.timezone,
    gstin: restaurant.gstin ?? '',
    pan: restaurant.pan ?? '',
    billingEmail: '',
    logoUrl: '',
    enableOrdering: restaurant.enableOrdering,
    enablePayment: restaurant.enablePayment,
    ...patch
  }
}
