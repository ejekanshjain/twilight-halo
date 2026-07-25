import { afterEach, describe, expect, test } from 'bun:test'
import {
  closeTableSessionWithInvoiceAction,
  previewSessionCloseAction
} from '~/app/(app)/actions/invoices'
import {
  createSessionOrderAction,
  startTableSessionAction
} from '~/app/(app)/actions/live-sessions'
import {
  deleteTableAction,
  getTablesAction,
  upsertTableAction
} from '~/app/(app)/actions/tables'
import {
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

  test('owner can delete a table', async () => {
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
})
