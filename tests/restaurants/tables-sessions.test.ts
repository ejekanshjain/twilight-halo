import { afterEach, describe, expect, test } from 'bun:test'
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
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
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
        price: 60,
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
