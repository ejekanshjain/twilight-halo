import { afterEach, describe, expect, setSystemTime, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { upsertCategoryAction } from '~/app/(app)/actions/categories'
import { inviteMemberAction } from '~/app/(app)/actions/members'
import { upsertMenuItemAction } from '~/app/(app)/actions/menu'
import { upsertTableAction } from '~/app/(app)/actions/tables'
import { generateUploadUrlAction } from '~/app/actions/uploads'
import { db } from '~/db'
import { fileUploadsTable, salesOrdersTable } from '~/db/schema'
import { assertOrderQuota, assertStorageQuota } from '~/lib/plan-limits'
import { isR2Configured } from '~/lib/storage'
import { asUser, expectData, expectServerError, Fixtures } from '../helpers'

describe('plan quotas', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('table quota blocks creating more tables than plan allows', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await fx.updatePlan(ws.plan.id, { maxTables: 1 })
    // ops already creates 1 table
    await fx.ops(ws.restaurant)

    expectServerError(
      await asUser(ws.owner, () =>
        upsertTableAction({
          restaurantId: ws.restaurant.id,
          name: 'Overflow',
          capacity: 2,
          isActive: true
        })
      )
    )
  })

  test('inactive tables do not consume the table quota', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await fx.updatePlan(ws.plan.id, { maxTables: 1 })
    const ops = await fx.ops(ws.restaurant)

    expectData(
      await asUser(ws.owner, () =>
        upsertTableAction({
          id: ops.table.id,
          restaurantId: ws.restaurant.id,
          name: ops.table.name,
          capacity: ops.table.capacity ?? 2,
          isActive: false
        })
      )
    )

    expectData(
      await asUser(ws.owner, () =>
        upsertTableAction({
          restaurantId: ws.restaurant.id,
          name: 'Replacement',
          capacity: 4,
          isActive: true
        })
      )
    )
  })

  test('reactivating a table is refused when the plan is already full', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await fx.updatePlan(ws.plan.id, { maxTables: 1 })
    const ops = await fx.ops(ws.restaurant)

    expectData(
      await asUser(ws.owner, () =>
        upsertTableAction({
          id: ops.table.id,
          restaurantId: ws.restaurant.id,
          name: ops.table.name,
          capacity: ops.table.capacity ?? 2,
          isActive: false
        })
      )
    )

    const replacement = await asUser(ws.owner, () =>
      upsertTableAction({
        restaurantId: ws.restaurant.id,
        name: 'Replacement',
        capacity: 4,
        isActive: true
      })
    )
    expectData(replacement)

    expectServerError(
      await asUser(ws.owner, () =>
        upsertTableAction({
          id: ops.table.id,
          restaurantId: ws.restaurant.id,
          name: ops.table.name,
          capacity: ops.table.capacity ?? 2,
          isActive: true
        })
      ),
      'tables'
    )
  })

  test('menu item quota blocks creating more items than plan allows', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await fx.updatePlan(ws.plan.id, { maxMenuItems: 1 })
    const ops = await fx.ops(ws.restaurant)

    expectServerError(
      await asUser(ws.owner, () =>
        upsertMenuItemAction({
          restaurantId: ws.restaurant.id,
          name: 'Extra Item',
          status: 'active',
          type: 'veg',
          categoryId: ops.category.id,
          price: '10',
          isAvailable: true,
          isFeatured: false,
          sortOrder: 0,
          isTaxable: false,
          imageUrls: []
        })
      )
    )
  })

  test('category quota is ceil(maxMenuItems/4)', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    // maxMenuItems=4 → category limit = 1
    await fx.updatePlan(ws.plan.id, { maxMenuItems: 4 })
    await fx.ops(ws.restaurant) // creates 1 category

    expectServerError(
      await asUser(ws.owner, () =>
        upsertCategoryAction({
          restaurantId: ws.restaurant.id,
          name: 'Another Category',
          sortOrder: 1
        })
      )
    )
  })

  test('within-quota creates still succeed', async () => {
    const ws = await fx.workspace({ plan: 'ultimate' })
    await fx.updatePlan(ws.plan.id, {
      maxTables: 10,
      maxMenuItems: 50,
      maxStaffUsers: 20
    })

    const table = await asUser(ws.owner, () =>
      upsertTableAction({
        restaurantId: ws.restaurant.id,
        name: 'OK Table',
        capacity: 4,
        isActive: true
      })
    )
    expectData(table)

    const cat = await asUser(ws.owner, () =>
      upsertCategoryAction({
        restaurantId: ws.restaurant.id,
        name: 'OK Cat',
        sortOrder: 0
      })
    )
    expectData(cat)

    const item = await asUser(ws.owner, () =>
      upsertMenuItemAction({
        restaurantId: ws.restaurant.id,
        name: 'OK Item',
        status: 'active',
        type: 'veg',
        categoryId: cat.data.id,
        price: '99',
        isAvailable: true,
        isFeatured: false,
        sortOrder: 0,
        isTaxable: false,
        imageUrls: []
      })
    )
    expectData(item)

    const invite = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: `ok-staff-${Date.now()}@example.com`,
        role: 'staff'
      })
    )
    expectData(invite)
  })
})

describe('storage quota', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  /** Seeds a tracked upload row that counts toward storage usage. */
  const seedUpload = async (
    ws: Awaited<ReturnType<Fixtures['workspace']>>,
    size: number,
    opts: { isTemp?: boolean } = {}
  ) => {
    const [row] = await db
      .insert(fileUploadsTable)
      .values({
        key: `uploads/restaurants/${ws.restaurant.id}/quota-${size}-${Math.random().toString(36).slice(2, 8)}.png`,
        originalName: 'quota.png',
        mimeType: 'image/png',
        size,
        isTemp: opts.isTemp ?? false,
        uploadedBy: ws.owner.id,
        restaurantId: ws.restaurant.id
      })
      .returning()
    if (!row) throw new Error('Failed to seed file upload')
    return row
  }

  test('blocks when confirmed usage plus new bytes exceeds plan storage', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    // 1 MB plan; seed 900 KB confirmed so a 200 KB upload fails.
    await fx.updatePlan(ws.plan.id, { maxStorageMb: 1 })
    await seedUpload(ws, 900 * 1024)

    await expect(
      assertStorageQuota(ws.restaurant.id, 200 * 1024)
    ).rejects.toThrow('file storage')
  })

  test('counts temporary uploads toward the cap', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await fx.updatePlan(ws.plan.id, { maxStorageMb: 1 })
    await seedUpload(ws, 900 * 1024, { isTemp: true })

    await expect(
      assertStorageQuota(ws.restaurant.id, 200 * 1024)
    ).rejects.toThrow('file storage')
  })

  test('allows uploads that fit under the remaining budget', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await fx.updatePlan(ws.plan.id, { maxStorageMb: 1 })
    await seedUpload(ws, 500 * 1024)

    await assertStorageQuota(ws.restaurant.id, 400 * 1024)
  })

  test('unlimited plan skips the storage sum', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await fx.updatePlan(ws.plan.id, { maxStorageMb: -1 })
    await seedUpload(ws, 50 * 1024 * 1024)

    await assertStorageQuota(ws.restaurant.id, 50 * 1024 * 1024)
  })

  test('scopes usage to one restaurant', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const neighbour = await fx.workspace({ plan: 'pro' })
    await fx.updatePlan(ws.plan.id, { maxStorageMb: 1 })
    await seedUpload(neighbour, 5 * 1024 * 1024)

    await assertStorageQuota(ws.restaurant.id, 512 * 1024)
  })

  test('minting a presigned URL rejects when the restaurant is over quota', async () => {
    if (!isR2Configured()) return

    const ws = await fx.workspace({ plan: 'pro' })
    await fx.updatePlan(ws.plan.id, { maxStorageMb: 1 })
    await seedUpload(ws, 900 * 1024)

    expectServerError(
      await asUser(ws.staff, () =>
        generateUploadUrlAction({
          filename: 'overflow.png',
          mimeType: 'image/png',
          size: 200 * 1024,
          restaurantId: ws.restaurant.id
        })
      ),
      'file storage'
    )
  })
})

describe('monthly order quota boundary', () => {
  const fx = new Fixtures()

  afterEach(() => {
    setSystemTime()
    return fx.cleanup()
  })

  /**
   * The quota resets on the restaurant's calendar. These cases sit in the gap
   * between the UTC month and the local one, where the two disagree about which
   * month an order belongs to.
   */
  /** Seeds one order for the restaurant and back-dates it. */
  const seedOrderAt = async (
    ws: Awaited<ReturnType<Fixtures['workspace']>>,
    createdAt: string
  ) => {
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      }
    })
    await db
      .update(salesOrdersTable)
      .set({ createdAt: new Date(createdAt) })
      .where(eq(salesOrdersTable.id, order.id))
  }

  test('an order the UTC month has already left still counts locally', async () => {
    // 18:00 on 31 January where the restaurant is, so its month is January.
    // UTC has already turned over to February.
    setSystemTime(new Date('2026-02-01T06:00:00.000Z'))

    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { timezone: 'Etc/GMT+12' }
    })
    await fx.updatePlan(ws.plan.id, { maxOrdersPerMonth: 1 })

    // Mid-January locally, which a UTC-month count would place in a month that
    // is already over and so would not count at all.
    await seedOrderAt(ws, '2026-01-15T00:00:00.000Z')

    expect(assertOrderQuota(ws.restaurant.id)).rejects.toThrow('monthly limit')
  })

  test('an order in the previous local month does not count', async () => {
    setSystemTime(new Date('2026-02-01T06:00:00.000Z'))

    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { timezone: 'Etc/GMT+12' }
    })
    await fx.updatePlan(ws.plan.id, { maxOrdersPerMonth: 1 })

    // December locally, so the January allowance is untouched.
    await seedOrderAt(ws, '2025-12-20T00:00:00.000Z')

    await assertOrderQuota(ws.restaurant.id)
  })

  test('the month boundary itself falls on the local midnight', async () => {
    setSystemTime(new Date('2026-02-01T06:00:00.000Z'))

    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { timezone: 'Etc/GMT+12' }
    })
    await fx.updatePlan(ws.plan.id, { maxOrdersPerMonth: 1 })

    // Midnight on 1 January where the restaurant is, to the millisecond. One
    // tick earlier is December and must not count.
    await seedOrderAt(ws, '2026-01-01T11:59:59.999Z')
    await assertOrderQuota(ws.restaurant.id)

    await seedOrderAt(ws, '2026-01-01T12:00:00.000Z')
    expect(assertOrderQuota(ws.restaurant.id)).rejects.toThrow('monthly limit')
  })

  test('an order the UTC month has not started yet still counts locally', async () => {
    // The mirror image: a restaurant ahead of UTC, whose local month began
    // while UTC was still in the previous one.
    setSystemTime(new Date('2026-02-01T00:00:00.000Z'))

    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { timezone: 'Pacific/Kiritimati' }
    })
    await fx.updatePlan(ws.plan.id, { maxOrdersPerMonth: 1 })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })

    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      }
    })
    // 02:00 on 1 February where the restaurant is, 12:00 on 31 January in UTC.
    await db
      .update(salesOrdersTable)
      .set({ createdAt: new Date('2026-01-31T12:00:00.000Z') })
      .where(eq(salesOrdersTable.id, order.id))

    expect(assertOrderQuota(ws.restaurant.id)).rejects.toThrow('monthly limit')
  })

  test('the count is scoped to one restaurant', async () => {
    setSystemTime(new Date('2026-02-15T12:00:00.000Z'))

    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { timezone: 'Asia/Kolkata' }
    })
    const neighbour = await fx.workspace({
      plan: 'pro',
      restaurant: { timezone: 'Asia/Kolkata' }
    })
    await fx.updatePlan(ws.plan.id, { maxOrdersPerMonth: 1 })

    const neighbourOps = await fx.ops(neighbour.restaurant, {
      menuPrice: '100.00'
    })
    await fx.seedOrder(neighbour.restaurant, {
      menuItem: {
        id: neighbourOps.menuItem.id,
        name: neighbourOps.menuItem.name,
        price: '100.00'
      }
    })

    // The neighbour's order must not consume this restaurant's allowance.
    await assertOrderQuota(ws.restaurant.id)
  })

  test('an unlimited plan skips the count entirely', async () => {
    setSystemTime(new Date('2026-02-15T12:00:00.000Z'))

    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { timezone: 'Asia/Kolkata' }
    })
    await fx.updatePlan(ws.plan.id, { maxOrdersPerMonth: -1 })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      }
    })

    await assertOrderQuota(ws.restaurant.id, 500)
  })
})
