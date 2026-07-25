import { afterEach, describe, test } from 'bun:test'
import { upsertCategoryAction } from '~/app/(app)/actions/categories'
import { inviteMemberAction } from '~/app/(app)/actions/members'
import { upsertMenuItemAction } from '~/app/(app)/actions/menu'
import { upsertTableAction } from '~/app/(app)/actions/tables'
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
          price: 10,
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
        price: 99,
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
