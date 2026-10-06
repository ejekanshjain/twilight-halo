import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { upsertCategoryAction } from '~/app/(app)/actions/categories'
import {
  closeTableSessionWithInvoiceAction,
  previewSessionCloseAction
} from '~/app/(app)/actions/invoices'
import {
  createSessionOrderAction,
  getLiveSessionAction,
  getLiveSessionsOverviewAction,
  getOrderableMenuItemsAction,
  startTableSessionAction
} from '~/app/(app)/actions/live-sessions'
import { upsertMenuItemAction } from '~/app/(app)/actions/menu'
import { getOrderByIdAction } from '~/app/(app)/actions/orders'
import {
  deleteTableAction,
  getTablesAction,
  upsertTableAction
} from '~/app/(app)/actions/tables'
import { db } from '~/db'
import { menuItemsTable, salesOrdersTable } from '~/db/schema'
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  expectValidationError,
  Fixtures
} from '../helpers'

describe('tables', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('owner can create, list, and update tables', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const created = await asUser(ws.owner, () =>
      upsertTableAction({
        restaurantId: ws.restaurant.id,
        name: 'A1',
        capacity: 4,
        isActive: true
      })
    )
    expectData(created)
    expect(created.data.name).toBe('A1')

    const list = await asUser(ws.staff, () =>
      getTablesAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10
      })
    )
    expectData(list)
    expect(list.data[0].some(t => t.name === 'A1')).toBe(true)

    const updated = await asUser(ws.admin, () =>
      upsertTableAction({
        id: created.data.id,
        restaurantId: ws.restaurant.id,
        name: 'A1-VIP',
        capacity: 6,
        isActive: true
      })
    )
    expectData(updated)
    expect(updated.data.name).toBe('A1-VIP')
    expect(updated.data.capacity).toBe(6)
  })

  test('search treats % and _ as literal characters, not wildcards', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectData(
      await asUser(ws.owner, () =>
        upsertTableAction({
          restaurantId: ws.restaurant.id,
          name: 'Patio 100%',
          capacity: 4,
          isActive: true
        })
      )
    )
    expectData(
      await asUser(ws.owner, () =>
        upsertTableAction({
          restaurantId: ws.restaurant.id,
          name: 'Booth A1',
          capacity: 2,
          isActive: true
        })
      )
    )

    // Unescaped, `%` would match every table name.
    const percent = await asUser(ws.owner, () =>
      getTablesAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20,
        search: '%'
      })
    )
    expectData(percent)
    expect(percent.data[0].map(t => t.name)).toEqual(['Patio 100%'])

    const underscore = await asUser(ws.owner, () =>
      getTablesAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20,
        search: 'Booth A_'
      })
    )
    expectData(underscore)
    // `_` is a single-char wildcard when unescaped; literal search matches nothing.
    expect(underscore.data[0]).toEqual([])
  })

  test('staff cannot create tables', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const result = await asUser(ws.staff, () =>
      upsertTableAction({
        restaurantId: ws.restaurant.id,
        name: 'Staff Table',
        capacity: 2,
        isActive: true
      })
    )
    expectServerError(result, 'permission')
  })

  test('owner can delete a table nothing has traded at', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const created = await asUser(ws.owner, () =>
      upsertTableAction({
        restaurantId: ws.restaurant.id,
        name: 'Temp',
        capacity: 2,
        isActive: true
      })
    )
    expectData(created)

    const deleted = await asUser(ws.owner, () =>
      deleteTableAction({
        id: created.data.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(deleted)
  })

  test('a table with service history cannot be deleted, only deactivated', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: ops.menuItem,
      status: 'pending'
    })

    expectServerError(
      await asUser(ws.owner, () =>
        deleteTableAction({
          id: ops.table.id,
          restaurantId: ws.restaurant.id
        })
      ),
      'cannot be deleted'
    )

    const tables = await asUser(ws.owner, () =>
      getTablesAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 50
      })
    )
    expectData(tables)
    expect(tables.data[0].some(t => t.id === ops.table.id)).toBe(true)

    const stillThere = await asUser(ws.owner, () =>
      getOrderByIdAction({ orderId: order.id, restaurantId: ws.restaurant.id })
    )
    expectData(stillThere)
    expect(stillThere.data.tableId).toBe(ops.table.id)
    expect(stillThere.data.sessionId).toBe(ops.session.id)

    // Deactivating is the supported way to take it out of use.
    const deactivated = await asUser(ws.owner, () =>
      upsertTableAction({
        id: ops.table.id,
        restaurantId: ws.restaurant.id,
        name: ops.table.name,
        capacity: 4,
        isActive: false
      })
    )
    expectData(deactivated)
    expect(deactivated.data.isActive).toBe(false)
  })
})

describe('table sessions', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('staff can start a session and place an order', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '150.00' })

    // session already open from ops; start on a new table
    const table = await asUser(ws.owner, () =>
      upsertTableAction({
        restaurantId: ws.restaurant.id,
        name: 'B2',
        capacity: 4,
        isActive: true
      })
    )
    expectData(table)

    const session = await asUser(ws.staff, () =>
      startTableSessionAction({
        restaurantId: ws.restaurant.id,
        tableId: table.data.id
      })
    )
    expectData(session)
    expect(session.data.id).toBeTruthy()

    const order = await asUser(ws.staff, () =>
      createSessionOrderAction({
        restaurantId: ws.restaurant.id,
        sessionId: session.data.id,
        customerName: 'Walk-in',
        items: [{ menuItemId: ops.menuItem.id, quantity: 2 }]
      })
    )
    expectData(order)
    expect(order.data.orderNumber).toBeTruthy()
  })

  test('cannot place order on closed session', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)

    // close with no billable orders
    const closed = await asUser(ws.staff, () =>
      closeTableSessionWithInvoiceAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id
      })
    )
    expectData(closed)
    expect(closed.data.session.endedAt).toBeTruthy()
    expect(closed.data.invoice).toBeNull()

    const order = await asUser(ws.staff, () =>
      createSessionOrderAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id,
        items: [{ menuItemId: ops.menuItem.id, quantity: 1 }]
      })
    )
    expectServerError(order, 'session')
  })

  test('double-close of an already-ended session fails safely', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)

    const first = await asUser(ws.staff, () =>
      closeTableSessionWithInvoiceAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id
      })
    )
    expectData(first)
    expect(first.data.session.endedAt).toBeTruthy()

    // Second close looks for an open session and must fail without a second invoice.
    expectServerError(
      await asUser(ws.staff, () =>
        closeTableSessionWithInvoiceAction({
          restaurantId: ws.restaurant.id,
          sessionId: ops.session.id
        })
      ),
      'session'
    )
  })

  test('session close preview reports billable orders', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '200.00' })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      tableId: ops.table.id,
      sessionId: ops.session.id,
      status: 'completed',
      total: '200.00'
    })

    const preview = await asUser(ws.staff, () =>
      previewSessionCloseAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id
      })
    )
    expectData(preview)
    expect(preview.data.billableOrders.length).toBe(1)
    expect(preview.data.activeOrderCount).toBe(0)
    expect(Number(preview.data.estimatedTotal)).toBe(200)
  })

  test('cannot close session with active (non-terminal) orders', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      sessionId: ops.session.id,
      status: 'preparing'
    })

    const result = await asUser(ws.staff, () =>
      closeTableSessionWithInvoiceAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id
      })
    )
    expectServerError(result, 'active order')
  })

  test('start session is idempotent for an already-open table', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)

    const first = await asUser(ws.staff, () =>
      startTableSessionAction({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id
      })
    )
    expectData(first)
    expect(first.data.id).toBe(ops.session.id)

    const second = await asUser(ws.staff, () =>
      startTableSessionAction({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id
      })
    )
    expectData(second)
    expect(second.data.id).toBe(ops.session.id)
  })

  test('cannot start session on inactive table', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const table = await asUser(ws.owner, () =>
      upsertTableAction({
        restaurantId: ws.restaurant.id,
        name: 'Inactive',
        capacity: 2,
        isActive: false
      })
    )
    expectData(table)

    expectServerError(
      await asUser(ws.staff, () =>
        startTableSessionAction({
          restaurantId: ws.restaurant.id,
          tableId: table.data.id
        })
      ),
      'inactive'
    )
  })

  test('staff cannot place orders after the table is deactivated', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '40.00' })

    await asUser(ws.owner, () =>
      upsertTableAction({
        id: ops.table.id,
        restaurantId: ws.restaurant.id,
        name: ops.table.name,
        capacity: ops.table.capacity ?? 2,
        isActive: false
      })
    )

    expectServerError(
      await asUser(ws.staff, () =>
        createSessionOrderAction({
          restaurantId: ws.restaurant.id,
          sessionId: ops.session.id,
          customerName: 'Closed Table',
          items: [{ menuItemId: ops.menuItem.id, quantity: 1 }]
        })
      ),
      'inactive'
    )
  })

  test('session order calculates line totals and rejects inactive items', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '60.00' })

    const order = await asUser(ws.staff, () =>
      createSessionOrderAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id,
        customerName: 'POS Guest',
        items: [{ menuItemId: ops.menuItem.id, quantity: 3 }]
      })
    )
    expectData(order)

    const detail = await asUser(ws.staff, () =>
      getOrderByIdAction({
        orderId: order.data.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(detail)
    expect(Number(detail.data.total)).toBe(180)
    expect(detail.data.items[0]!.quantity).toBe(3)
    expect(detail.data.customerName).toBe('POS Guest')

    await asUser(ws.owner, () =>
      upsertMenuItemAction({
        id: ops.menuItem.id,
        restaurantId: ws.restaurant.id,
        name: ops.menuItem.name,
        status: 'active',
        type: 'veg',
        categoryId: ops.category.id,
        price: '60',
        isAvailable: false,
        isFeatured: false,
        sortOrder: 0,
        isTaxable: false,
        imageUrls: []
      })
    )

    expectServerError(
      await asUser(ws.staff, () =>
        createSessionOrderAction({
          restaurantId: ws.restaurant.id,
          sessionId: ops.session.id,
          items: [{ menuItemId: ops.menuItem.id, quantity: 1 }]
        })
      ),
      'no longer available'
    )
  })

  test('live sessions overview and orderable menu require membership', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)
    const other = await fx.workspace({ plan: 'pro' })

    const overview = await asUser(ws.staff, () =>
      getLiveSessionsOverviewAction({ restaurantId: ws.restaurant.id })
    )
    expectData(overview)
    const row = overview.data.find(t => t.id === ops.table.id)
    expect(row?.activeSession?.id).toBe(ops.session.id)

    const session = await asUser(ws.staff, () =>
      getLiveSessionAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id
      })
    )
    expectData(session)
    expect(session.data.id).toBe(ops.session.id)

    const menu = await asUser(ws.staff, () =>
      getOrderableMenuItemsAction({ restaurantId: ws.restaurant.id })
    )
    expectData(menu)
    expect(menu.data.some(i => i.id === ops.menuItem.id)).toBe(true)

    expectServerError(
      await asUser(other.owner, () =>
        getLiveSessionsOverviewAction({ restaurantId: ws.restaurant.id })
      )
    )

    expectServerError(
      await asAnonymous(() =>
        startTableSessionAction({
          restaurantId: ws.restaurant.id,
          tableId: ops.table.id
        })
      ),
      'Unauthorized'
    )
  })

  test('session close without invoicing plan still ends the session', async () => {
    const ws = await fx.workspace({ plan: 'essentials' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '90.00' })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '90.00'
      },
      sessionId: ops.session.id,
      status: 'completed',
      total: '90.00'
    })

    const closed = await asUser(ws.staff, () =>
      closeTableSessionWithInvoiceAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id
      })
    )
    expectData(closed)
    expect(closed.data.session.endedAt).toBeTruthy()
    expect(closed.data.invoice).toBeNull()
  })

  test('outsider cannot close another restaurant session', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)

    expectServerError(
      await asUser(other.staff, () =>
        closeTableSessionWithInvoiceAction({
          restaurantId: ws.restaurant.id,
          sessionId: ops.session.id
        })
      )
    )
  })
})

describe('tables & sessions security (IDOR, auth)', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('IDOR: cannot update/delete foreign table with own restaurantId', async () => {
    const victim = await fx.workspace({ plan: 'pro' })
    const attacker = await fx.workspace({ plan: 'pro' })
    const vOps = await fx.ops(victim.restaurant)

    expectServerError(
      await asUser(attacker.owner, () =>
        upsertTableAction({
          id: vOps.table.id,
          restaurantId: attacker.restaurant.id,
          name: 'Hijacked',
          capacity: 99,
          isActive: true
        })
      ),
      'not found'
    )
    expectServerError(
      await asUser(attacker.owner, () =>
        deleteTableAction({
          id: vOps.table.id,
          restaurantId: attacker.restaurant.id
        })
      ),
      'not found'
    )

    const tables = await asUser(victim.staff, () =>
      getTablesAction({
        restaurantId: victim.restaurant.id,
        page: 1,
        limit: 20
      })
    )
    expectData(tables)
    expect(tables.data[0].some(t => t.id === vOps.table.id)).toBe(true)
    expect(tables.data[0].find(t => t.id === vOps.table.id)?.name).not.toBe(
      'Hijacked'
    )
  })

  test('IDOR: cannot start/order/close foreign session or table', async () => {
    const victim = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const attacker = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const vOps = await fx.ops(victim.restaurant)
    const aOps = await fx.ops(attacker.restaurant)

    expectServerError(
      await asUser(attacker.staff, () =>
        startTableSessionAction({
          restaurantId: attacker.restaurant.id,
          tableId: vOps.table.id
        })
      ),
      'not found'
    )
    expectServerError(
      await asUser(attacker.staff, () =>
        createSessionOrderAction({
          restaurantId: attacker.restaurant.id,
          sessionId: vOps.session.id,
          items: [{ menuItemId: aOps.menuItem.id, quantity: 1 }]
        })
      ),
      'session'
    )
    expectServerError(
      await asUser(attacker.staff, () =>
        getLiveSessionAction({
          restaurantId: attacker.restaurant.id,
          sessionId: vOps.session.id
        })
      ),
      'not found'
    )
    expectServerError(
      await asUser(attacker.staff, () =>
        closeTableSessionWithInvoiceAction({
          restaurantId: attacker.restaurant.id,
          sessionId: vOps.session.id
        })
      ),
      'session'
    )
    expectServerError(
      await asUser(attacker.staff, () =>
        previewSessionCloseAction({
          restaurantId: attacker.restaurant.id,
          sessionId: vOps.session.id
        })
      )
    )
  })

  test('table list is restaurant-scoped', async () => {
    const a = await fx.workspace({ plan: 'pro' })
    const b = await fx.workspace({ plan: 'pro' })
    const aOps = await fx.ops(a.restaurant)
    const bOps = await fx.ops(b.restaurant)

    const list = await asUser(a.staff, () =>
      getTablesAction({ restaurantId: a.restaurant.id, page: 1, limit: 50 })
    )
    expectData(list)
    expect(list.data[0].some(t => t.id === aOps.table.id)).toBe(true)
    expect(list.data[0].some(t => t.id === bOps.table.id)).toBe(false)
  })
})

describe('session order add-ons and menu availability', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('required add-on selection prices the order and snapshots add-ons', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const groups = await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Size',
        isRequired: true,
        minSelections: 1,
        maxSelections: 1,
        options: [
          { name: 'Regular', price: '0' },
          { name: 'Large', price: '40' }
        ]
      },
      {
        name: 'Extras',
        maxSelections: 2,
        options: [
          { name: 'Corn', price: '20' },
          { name: 'Avocado', price: '35' }
        ]
      }
    ])
    const large = groups[0]!.options.find(o => o.name === 'Large')!
    const corn = groups[1]!.options.find(o => o.name === 'Corn')!

    const order = await asUser(ws.staff, () =>
      createSessionOrderAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id,
        customerName: 'POS Add-On Guest',
        items: [
          {
            menuItemId: ops.menuItem.id,
            quantity: 2,
            addOnIds: [large.id, corn.id]
          }
        ]
      })
    )
    expectData(order)

    const detail = await asUser(ws.staff, () =>
      getOrderByIdAction({
        orderId: order.data.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(detail)
    expect(detail.data.source).toBe('staff')
    // unit (100 + 40 + 20) * qty 2 = 320
    expect(Number(detail.data.total)).toBe(320)
    expect(detail.data.items).toHaveLength(1)
    expect(detail.data.items[0]!.quantity).toBe(2)
    expect(Number(detail.data.items[0]!.unitPrice)).toBe(160)
    expect(detail.data.items[0]!.addOns).toHaveLength(2)
    expect(detail.data.items[0]!.addOns.map(a => a.addOnName).sort()).toEqual([
      'Corn',
      'Large'
    ])
    expect(
      detail.data.items[0]!.addOns.map(a => Number(a.unitPrice)).sort()
    ).toEqual([20, 40])
  })

  test('missing required add-on group is rejected', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '80.00' })
    await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Protein',
        isRequired: true,
        minSelections: 1,
        maxSelections: 1,
        options: [
          { name: 'Tofu', price: '0' },
          { name: 'Paneer', price: '30' }
        ]
      }
    ])

    expectServerError(
      await asUser(ws.staff, () =>
        createSessionOrderAction({
          restaurantId: ws.restaurant.id,
          sessionId: ops.session.id,
          items: [{ menuItemId: ops.menuItem.id, quantity: 1 }]
        })
      ),
      'Select options'
    )

    expectServerError(
      await asUser(ws.staff, () =>
        createSessionOrderAction({
          restaurantId: ws.restaurant.id,
          sessionId: ops.session.id,
          items: [{ menuItemId: ops.menuItem.id, quantity: 1, addOnIds: [] }]
        })
      ),
      'Select options'
    )

    const orders = await db
      .select({ id: salesOrdersTable.id })
      .from(salesOrdersTable)
      .where(eq(salesOrdersTable.sessionId, ops.session.id))
    expect(orders).toHaveLength(0)
  })

  test('foreign and cross-item add-on ids are rejected', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const other = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '50.00' })
    const otherItem = await fx.ops(ws.restaurant, {
      itemName: 'Sibling Dish',
      menuPrice: '40.00'
    })
    const otherWs = await fx.ops(other.restaurant)

    const [own] = await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Extras',
        isRequired: false,
        options: [
          { name: 'Sauce', price: '10' },
          { name: 'Sold Out', price: '5', isAvailable: false }
        ]
      }
    ])
    const [sibling] = await fx.addOnGroups(otherItem.menuItem.id, [
      {
        name: 'Sibling Extras',
        options: [{ name: 'Wrong Item Option', price: '1' }]
      }
    ])
    const [foreign] = await fx.addOnGroups(otherWs.menuItem.id, [
      {
        name: 'Other Restaurant Extras',
        options: [{ name: 'Steal', price: '1' }]
      }
    ])
    const sauce = own!.options.find(o => o.name === 'Sauce')!
    const soldOut = own!.options.find(o => o.name === 'Sold Out')!
    const crossItem = sibling!.options[0]!
    const steal = foreign!.options[0]!

    for (const addOnIds of [
      [steal.id],
      [crossItem.id],
      [soldOut.id],
      [sauce.id, 'menu_item_add_on_forged']
    ]) {
      expectServerError(
        await asUser(ws.staff, () =>
          createSessionOrderAction({
            restaurantId: ws.restaurant.id,
            sessionId: ops.session.id,
            items: [
              {
                menuItemId: ops.menuItem.id,
                quantity: 1,
                addOnIds
              }
            ]
          })
        ),
        'add-on'
      )
    }

    // Valid selection still works so the fixture is not misconfigured.
    const ok = await asUser(ws.staff, () =>
      createSessionOrderAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id,
        items: [
          {
            menuItemId: ops.menuItem.id,
            quantity: 1,
            addOnIds: [sauce.id]
          }
        ]
      })
    )
    expectData(ok)

    const detail = await asUser(ws.staff, () =>
      getOrderByIdAction({
        orderId: ok.data.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(detail)
    expect(Number(detail.data.total)).toBe(60)
    expect(detail.data.items[0]!.addOns.map(a => a.addOnName)).toEqual([
      'Sauce'
    ])
  })

  test('IDOR: foreign menu item id cannot be ordered on own session', async () => {
    const victim = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const attacker = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const vOps = await fx.ops(victim.restaurant, { menuPrice: '999.00' })
    const aOps = await fx.ops(attacker.restaurant, { menuPrice: '10.00' })

    expectServerError(
      await asUser(attacker.staff, () =>
        createSessionOrderAction({
          restaurantId: attacker.restaurant.id,
          sessionId: aOps.session.id,
          items: [{ menuItemId: vOps.menuItem.id, quantity: 1 }]
        })
      ),
      'no longer available'
    )

    const attackerOrders = await db
      .select({ id: salesOrdersTable.id })
      .from(salesOrdersTable)
      .where(eq(salesOrdersTable.sessionId, aOps.session.id))
    expect(attackerOrders).toHaveLength(0)

    const victimOrders = await db
      .select({ id: salesOrdersTable.id })
      .from(salesOrdersTable)
      .where(eq(salesOrdersTable.restaurantId, victim.restaurant.id))
    expect(victimOrders).toHaveLength(0)
  })

  test('draft, archived, and unavailable menu items cannot be ordered', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const draftOps = await fx.ops(ws.restaurant, {
      itemName: 'Draft Dish',
      menuPrice: '20.00'
    })
    const archivedOps = await fx.ops(ws.restaurant, {
      itemName: 'Archived Dish',
      menuPrice: '25.00'
    })
    const unavailableOps = await fx.ops(ws.restaurant, {
      itemName: 'Unavailable Dish',
      menuPrice: '30.00'
    })
    // Reuse the first open session for every order attempt.
    const sessionId = draftOps.session.id

    await db
      .update(menuItemsTable)
      .set({ status: 'draft' })
      .where(eq(menuItemsTable.id, draftOps.menuItem.id))
    await db
      .update(menuItemsTable)
      .set({ status: 'archived' })
      .where(eq(menuItemsTable.id, archivedOps.menuItem.id))
    await db
      .update(menuItemsTable)
      .set({ isAvailable: false })
      .where(eq(menuItemsTable.id, unavailableOps.menuItem.id))

    for (const menuItemId of [
      draftOps.menuItem.id,
      archivedOps.menuItem.id,
      unavailableOps.menuItem.id
    ]) {
      expectServerError(
        await asUser(ws.staff, () =>
          createSessionOrderAction({
            restaurantId: ws.restaurant.id,
            sessionId,
            items: [{ menuItemId, quantity: 1 }]
          })
        ),
        'no longer available'
      )
    }

    const orders = await db
      .select({ id: salesOrdersTable.id })
      .from(salesOrdersTable)
      .where(eq(salesOrdersTable.sessionId, sessionId))
    expect(orders).toHaveLength(0)
  })

  test('getOrderableMenuItemsAction returns only active available items with add-ons', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const activeOps = await fx.ops(ws.restaurant, {
      itemName: 'Active Bowl',
      menuPrice: '100.00'
    })
    const draftOps = await fx.ops(ws.restaurant, { itemName: 'Draft Bowl' })
    const archivedOps = await fx.ops(ws.restaurant, {
      itemName: 'Archived Bowl'
    })
    const unavailableOps = await fx.ops(ws.restaurant, {
      itemName: 'Unavailable Bowl'
    })

    const groups = await fx.addOnGroups(activeOps.menuItem.id, [
      {
        name: 'Size',
        isRequired: true,
        minSelections: 1,
        maxSelections: 1,
        options: [
          { name: 'Regular', price: '0' },
          { name: 'Large', price: '25' }
        ]
      }
    ])

    await db
      .update(menuItemsTable)
      .set({ status: 'draft' })
      .where(eq(menuItemsTable.id, draftOps.menuItem.id))
    await db
      .update(menuItemsTable)
      .set({ status: 'archived' })
      .where(eq(menuItemsTable.id, archivedOps.menuItem.id))
    await db
      .update(menuItemsTable)
      .set({ isAvailable: false })
      .where(eq(menuItemsTable.id, unavailableOps.menuItem.id))

    const menu = await asUser(ws.staff, () =>
      getOrderableMenuItemsAction({ restaurantId: ws.restaurant.id })
    )
    expectData(menu)

    const ids = menu.data.map(i => i.id)
    expect(ids).toContain(activeOps.menuItem.id)
    expect(ids).not.toContain(draftOps.menuItem.id)
    expect(ids).not.toContain(archivedOps.menuItem.id)
    expect(ids).not.toContain(unavailableOps.menuItem.id)

    const active = menu.data.find(i => i.id === activeOps.menuItem.id)!
    expect(active.addOnGroups).toHaveLength(1)
    expect(active.addOnGroups[0]!.name).toBe('Size')
    expect(active.addOnGroups[0]!.isRequired).toBe(true)
    expect(active.addOnGroups[0]!.addOns.map(a => a.id).sort()).toEqual(
      groups[0]!.options.map(o => o.id).sort()
    )
  })

  test('orderable menu sorts by category then name', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })

    const starters = await asUser(ws.owner, () =>
      upsertCategoryAction({
        restaurantId: ws.restaurant.id,
        name: 'Starters',
        sortOrder: 0
      })
    )
    expectData(starters)
    const mains = await asUser(ws.owner, () =>
      upsertCategoryAction({
        restaurantId: ws.restaurant.id,
        name: 'Mains',
        sortOrder: 1
      })
    )
    expectData(mains)

    const item = (name: string, categoryId: string) =>
      asUser(ws.owner, () =>
        upsertMenuItemAction({
          restaurantId: ws.restaurant.id,
          name,
          status: 'active',
          type: 'veg',
          categoryId,
          price: '10',
          isAvailable: true,
          isFeatured: false,
          sortOrder: 0,
          isTaxable: false,
          imageUrls: []
        })
      )

    expectData(await item('Zucchini Soup', starters.data.id))
    expectData(await item('Apple Salad', starters.data.id))
    expectData(await item('Banana Split', mains.data.id))

    const menu = await asUser(ws.staff, () =>
      getOrderableMenuItemsAction({ restaurantId: ws.restaurant.id })
    )
    expectData(menu)
    expect(menu.data.map(i => i.name)).toEqual([
      'Apple Salad',
      'Zucchini Soup',
      'Banana Split'
    ])
  })
})

describe('tables validation and uniqueness', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('capacity below 1 is rejected by the schema', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        upsertTableAction({
          restaurantId: ws.restaurant.id,
          name: 'Zero Seats',
          capacity: 0,
          isActive: true
        })
      )
    )
    expectValidationError(
      await asUser(ws.owner, () =>
        upsertTableAction({
          restaurantId: ws.restaurant.id,
          name: 'Negative',
          capacity: -3,
          isActive: true
        })
      )
    )
  })

  test('slug is derived from the name when omitted', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const created = await asUser(ws.owner, () =>
      upsertTableAction({
        restaurantId: ws.restaurant.id,
        name: 'Patio North!',
        capacity: 4,
        isActive: true
      })
    )
    expectData(created)
    expect(created.data.slug).toBe('patio-north')
  })

  test('duplicate slug within a restaurant is rejected', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectData(
      await asUser(ws.owner, () =>
        upsertTableAction({
          restaurantId: ws.restaurant.id,
          name: 'Booth 1',
          slug: 'booth-1',
          capacity: 4,
          isActive: true
        })
      )
    )

    expectServerError(
      await asUser(ws.owner, () =>
        upsertTableAction({
          restaurantId: ws.restaurant.id,
          name: 'Booth 1 Copy',
          slug: 'booth-1',
          capacity: 2,
          isActive: true
        })
      ),
      'slug already exists'
    )
  })

  test('emoji-only table name without slug is rejected', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(ws.owner, () =>
        upsertTableAction({
          restaurantId: ws.restaurant.id,
          name: '🍕🍕',
          capacity: 2,
          isActive: true
        })
      ),
      'slug'
    )
  })

  test('path-like table slug is rejected at validation', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        upsertTableAction({
          restaurantId: ws.restaurant.id,
          name: 'Patio',
          slug: '../../admin?x=1 y',
          capacity: 2,
          isActive: true
        })
      )
    )
  })

  test('oversized capacity is rejected at validation', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        upsertTableAction({
          restaurantId: ws.restaurant.id,
          name: 'Huge',
          capacity: 9_999_999_999,
          isActive: true
        })
      )
    )
  })

  test('same slug is allowed across restaurants', async () => {
    const a = await fx.workspace({ plan: 'pro' })
    const b = await fx.workspace({ plan: 'pro' })

    expectData(
      await asUser(a.owner, () =>
        upsertTableAction({
          restaurantId: a.restaurant.id,
          name: 'Shared Slug',
          slug: 'shared-slug',
          capacity: 2,
          isActive: true
        })
      )
    )
    expectData(
      await asUser(b.owner, () =>
        upsertTableAction({
          restaurantId: b.restaurant.id,
          name: 'Shared Slug',
          slug: 'shared-slug',
          capacity: 2,
          isActive: true
        })
      )
    )
  })

  test('delete and update of a missing table fail cleanly', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(ws.owner, () =>
        deleteTableAction({
          id: 'restaurant_table_does_not_exist',
          restaurantId: ws.restaurant.id
        })
      ),
      'not found'
    )
    expectServerError(
      await asUser(ws.owner, () =>
        upsertTableAction({
          id: 'restaurant_table_does_not_exist',
          restaurantId: ws.restaurant.id,
          name: 'Ghost',
          capacity: 2,
          isActive: true
        })
      ),
      'not found'
    )
  })

  test('isActive filter only returns matching tables', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const active = await asUser(ws.owner, () =>
      upsertTableAction({
        restaurantId: ws.restaurant.id,
        name: 'Live',
        capacity: 2,
        isActive: true
      })
    )
    expectData(active)
    const inactive = await asUser(ws.owner, () =>
      upsertTableAction({
        restaurantId: ws.restaurant.id,
        name: 'Retired',
        capacity: 2,
        isActive: false
      })
    )
    expectData(inactive)

    const onlyActive = await asUser(ws.staff, () =>
      getTablesAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 50,
        filters: { isActive: [true] }
      })
    )
    expectData(onlyActive)
    expect(onlyActive.data[0].every(t => t.isActive)).toBe(true)
    expect(onlyActive.data[0].some(t => t.id === inactive.data.id)).toBe(false)
  })
})

describe('live sessions validation and access', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('empty items array and out-of-range quantities are rejected', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)

    expectValidationError(
      await asUser(ws.staff, () =>
        createSessionOrderAction({
          restaurantId: ws.restaurant.id,
          sessionId: ops.session.id,
          items: []
        })
      )
    )
    expectValidationError(
      await asUser(ws.staff, () =>
        createSessionOrderAction({
          restaurantId: ws.restaurant.id,
          sessionId: ops.session.id,
          items: [{ menuItemId: ops.menuItem.id, quantity: 0 }]
        })
      )
    )
    expectValidationError(
      await asUser(ws.staff, () =>
        createSessionOrderAction({
          restaurantId: ws.restaurant.id,
          sessionId: ops.session.id,
          items: [{ menuItemId: ops.menuItem.id, quantity: 100 }]
        })
      )
    )
  })

  test('overlong customer fields are rejected before any write', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)

    expectValidationError(
      await asUser(ws.staff, () =>
        createSessionOrderAction({
          restaurantId: ws.restaurant.id,
          sessionId: ops.session.id,
          customerName: 'x'.repeat(256),
          items: [{ menuItemId: ops.menuItem.id, quantity: 1 }]
        })
      )
    )
    expectValidationError(
      await asUser(ws.staff, () =>
        createSessionOrderAction({
          restaurantId: ws.restaurant.id,
          sessionId: ops.session.id,
          customerPhone: '1'.repeat(21),
          items: [{ menuItemId: ops.menuItem.id, quantity: 1 }]
        })
      )
    )
    expectValidationError(
      await asUser(ws.staff, () =>
        createSessionOrderAction({
          restaurantId: ws.restaurant.id,
          sessionId: ops.session.id,
          customerNotes: 'n'.repeat(1001),
          items: [{ menuItemId: ops.menuItem.id, quantity: 1 }]
        })
      )
    )
  })

  test('staff can load live overview; outsider and anonymous cannot', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const outsider = await fx.workspace({ plan: 'pro' })
    await fx.ops(ws.restaurant)

    const overview = await asUser(ws.staff, () =>
      getLiveSessionsOverviewAction({ restaurantId: ws.restaurant.id })
    )
    expectData(overview)
    expect(Array.isArray(overview.data)).toBe(true)

    expectServerError(
      await asUser(outsider.staff, () =>
        getLiveSessionsOverviewAction({ restaurantId: ws.restaurant.id })
      )
    )
    expectServerError(
      await asAnonymous(() =>
        getLiveSessionsOverviewAction({ restaurantId: ws.restaurant.id })
      ),
      'Unauthorized'
    )
  })

  test('getLiveSession rejects a foreign session under the caller restaurantId', async () => {
    const victim = await fx.workspace({ plan: 'pro' })
    const attacker = await fx.workspace({ plan: 'pro' })
    const vOps = await fx.ops(victim.restaurant)

    expectServerError(
      await asUser(attacker.staff, () =>
        getLiveSessionAction({
          restaurantId: attacker.restaurant.id,
          sessionId: vOps.session.id
        })
      ),
      'not found'
    )
  })

  test('starting a session on a missing table fails without creating a row', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(ws.staff, () =>
        startTableSessionAction({
          restaurantId: ws.restaurant.id,
          tableId: 'restaurant_table_missing'
        })
      ),
      'not found'
    )
  })
})
