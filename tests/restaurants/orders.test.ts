import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import {
  closeTableSessionWithInvoiceAction,
  createInvoiceFromOrdersAction,
  voidInvoiceAction
} from '~/app/(app)/actions/invoices'
import {
  createSessionOrderAction,
  startTableSessionAction
} from '~/app/(app)/actions/live-sessions'
import {
  getOrderByIdAction,
  getOrdersAction,
  revertOrderStatusAction,
  updateOrderItemsAction,
  updateOrderStatusAction
} from '~/app/(app)/actions/orders'
import { upsertTableAction } from '~/app/(app)/actions/tables'
import { db } from '~/db'
import {
  invoiceOrdersTable,
  invoicesTable,
  salesOrdersTable
} from '~/db/schema'
import { MAX_FILTER_VALUES } from '~/lib/constants'
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  expectValidationError,
  Fixtures
} from '../helpers'

describe('orders', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('status transitions follow the state machine', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      sessionId: ops.session.id,
      status: 'pending'
    })

    const toPreparing = await asUser(ws.staff, () =>
      updateOrderStatusAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id,
        status: 'preparing'
      })
    )
    expectData(toPreparing)

    // skip ready → completed is invalid
    const skip = await asUser(ws.staff, () =>
      updateOrderStatusAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id,
        status: 'completed'
      })
    )
    expectServerError(skip, 'Cannot change order status')

    await asUser(ws.staff, () =>
      updateOrderStatusAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id,
        status: 'ready'
      })
    )
    const completed = await asUser(ws.staff, () =>
      updateOrderStatusAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id,
        status: 'completed'
      })
    )
    expectData(completed)

    // terminal: cannot go back
    const back = await asUser(ws.staff, () =>
      updateOrderStatusAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id,
        status: 'preparing'
      })
    )
    expectServerError(back, 'already completed')
  })

  describe('undoing a status change', () => {
    /** One order in an open session, plus a shorthand that undoes a step. */
    async function setup(
      status: 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'
    ) {
      const ws = await fx.workspace({ plan: 'pro' })
      const ops = await fx.ops(ws.restaurant)
      const order = await fx.seedOrder(ws.restaurant, {
        menuItem: ops.menuItem,
        tableId: ops.table.id,
        sessionId: ops.session.id,
        status
      })
      const revert = (
        from: 'preparing' | 'ready' | 'completed',
        user = ws.staff
      ) =>
        asUser(user, () =>
          revertOrderStatusAction({
            orderId: order.id,
            restaurantId: ws.restaurant.id,
            from
          })
        )
      const currentStatus = async () => {
        const [row] = await db
          .select({ status: salesOrdersTable.status })
          .from(salesOrdersTable)
          .where(eq(salesOrdersTable.id, order.id))
        return row?.status
      }
      return { ws, ops, order, revert, currentStatus }
    }

    test('steps back one status at a time, down to pending', async () => {
      const { revert, currentStatus } = await setup('completed')

      expectData(await revert('completed'))
      expect(await currentStatus()).toBe('ready')
      expectData(await revert('ready'))
      expect(await currentStatus()).toBe('preparing')
      expectData(await revert('preparing'))
      expect(await currentStatus()).toBe('pending')
    })

    test('an order moves forward again after a step back', async () => {
      const { ws, order, revert, currentStatus } = await setup('completed')
      expectData(await revert('completed'))

      const completed = await asUser(ws.staff, () =>
        updateOrderStatusAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id,
          status: 'completed'
        })
      )
      expectData(completed)
      expect(completed.data.changed).toBe(true)
      expect(await currentStatus()).toBe('completed')
    })

    test('a repeated undo from a stale screen steps back once', async () => {
      const { revert, currentStatus } = await setup('completed')

      expectData(await revert('completed'))
      expectServerError(await revert('completed'), 'is now ready')
      expect(await currentStatus()).toBe('ready')
    })

    test('does not reopen a cancelled order', async () => {
      const { revert, currentStatus } = await setup('cancelled')

      expectServerError(await revert('ready'), 'is now cancelled')
      expect(await currentStatus()).toBe('cancelled')
    })

    test('waits for the invoice to be voided', async () => {
      const { ws, order, revert, currentStatus } = await setup('completed')
      const invoice = await asUser(ws.owner, () =>
        createInvoiceFromOrdersAction({
          restaurantId: ws.restaurant.id,
          salesOrderIds: [order.id],
          customer: { customerName: 'Test Guest' }
        })
      )
      expectData(invoice)

      expectServerError(await revert('completed'), 'active invoice')
      expect(await currentStatus()).toBe('completed')

      expectData(
        await asUser(ws.owner, () =>
          voidInvoiceAction({
            restaurantId: ws.restaurant.id,
            invoiceId: invoice.data.id,
            voidReason: 'Wrong order'
          })
        )
      )
      expectData(await revert('completed'))
      expect(await currentStatus()).toBe('ready')
    })

    test('a move someone else already made is not reported as yours', async () => {
      const { ws, order } = await setup('pending')
      const prepare = () =>
        asUser(ws.staff, () =>
          updateOrderStatusAction({
            orderId: order.id,
            restaurantId: ws.restaurant.id,
            status: 'preparing'
          })
        )

      const first = await prepare()
      const second = await prepare()
      expectData(first)
      expectData(second)
      expect(first.data.changed).toBe(true)
      expect(second.data.changed).toBe(false)
    })

    test('the board learns about an active invoice, not a voided one', async () => {
      const { ws, order } = await setup('completed')
      const invoiceLinks = async () => {
        const result = await asUser(ws.staff, () =>
          getOrdersAction({
            restaurantId: ws.restaurant.id,
            page: 1,
            limit: 10
          })
        )
        expectData(result)
        return result.data[0][0]?.invoiceOrders
      }
      expect(await invoiceLinks()).toEqual([])

      const invoice = await asUser(ws.owner, () =>
        createInvoiceFromOrdersAction({
          restaurantId: ws.restaurant.id,
          salesOrderIds: [order.id],
          customer: { customerName: 'Test Guest' }
        })
      )
      expectData(invoice)
      expect(await invoiceLinks()).toEqual([{ invoiceId: invoice.data.id }])

      expectData(
        await asUser(ws.owner, () =>
          voidInvoiceAction({
            restaurantId: ws.restaurant.id,
            invoiceId: invoice.data.id,
            voidReason: 'Wrong order'
          })
        )
      )
      expect(await invoiceLinks()).toEqual([])
    })

    test('does not put an active order back in a closed session', async () => {
      const { ws, ops, order, revert, currentStatus } = await setup('completed')
      const closed = await asUser(ws.staff, () =>
        closeTableSessionWithInvoiceAction({
          restaurantId: ws.restaurant.id,
          sessionId: ops.session.id,
          customer: { customerName: 'Test Guest' }
        })
      )
      expectData(closed)
      // Release the order, so the closed session is the only thing in the way.
      await db
        .update(invoiceOrdersTable)
        .set({ releasedAt: new Date() })
        .where(eq(invoiceOrdersTable.salesOrderId, order.id))

      expectServerError(await revert('completed'), 'session')
      expect(await currentStatus()).toBe('completed')
    })

    test('rejects someone from another restaurant', async () => {
      const { order, revert, currentStatus } = await setup('ready')
      const other = await fx.workspace({ plan: 'pro' })

      expectServerError(await revert('ready', other.owner))
      // Their own restaurant passes the access check, but not with this order.
      expectServerError(
        await asUser(other.owner, () =>
          revertOrderStatusAction({
            orderId: order.id,
            restaurantId: other.restaurant.id,
            from: 'ready'
          })
        ),
        'Order not found'
      )
      expect(await currentStatus()).toBe('ready')
    })
  })

  test('can cancel pending order but not after completion', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const pending = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      status: 'pending'
    })

    const cancelled = await asUser(ws.staff, () =>
      updateOrderStatusAction({
        orderId: pending.id,
        restaurantId: ws.restaurant.id,
        status: 'cancelled'
      })
    )
    expectData(cancelled)

    const completed = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      status: 'completed'
    })
    const cancelCompleted = await asUser(ws.staff, () =>
      updateOrderStatusAction({
        orderId: completed.id,
        restaurantId: ws.restaurant.id,
        status: 'cancelled'
      })
    )
    expectServerError(cancelCompleted, 'already completed')
  })

  test('re-sending cancelled does not rewrite the cancellation audit trail', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      status: 'pending'
    })

    expectData(
      await asUser(ws.staff, () =>
        updateOrderStatusAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id,
          status: 'cancelled'
        })
      )
    )

    const afterFirst = await db.query.salesOrdersTable.findFirst({
      where: eq(salesOrdersTable.id, order.id),
      columns: {
        status: true,
        cancelledAt: true,
        cancelledByUserId: true,
        cancellationReason: true,
        updatedAt: true
      }
    })
    expect(afterFirst?.status).toBe('cancelled')
    expect(afterFirst?.cancelledByUserId).toBe(ws.staff.id)
    expect(afterFirst?.cancelledAt).toBeTruthy()
    const firstCancelledAt = afterFirst!.cancelledAt!
    const firstUpdatedAt = afterFirst!.updatedAt

    // Another staff member re-submits cancelled (e.g. double-click / stale UI)
    expectData(
      await asUser(ws.admin, () =>
        updateOrderStatusAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id,
          status: 'cancelled'
        })
      )
    )

    const afterSecond = await db.query.salesOrdersTable.findFirst({
      where: eq(salesOrdersTable.id, order.id),
      columns: {
        status: true,
        cancelledAt: true,
        cancelledByUserId: true,
        cancellationReason: true,
        updatedAt: true
      }
    })
    expect(afterSecond?.status).toBe('cancelled')
    expect(afterSecond?.cancelledByUserId).toBe(ws.staff.id)
    expect(afterSecond?.cancelledAt?.getTime()).toBe(firstCancelledAt.getTime())
    expect(afterSecond?.updatedAt.getTime()).toBe(firstUpdatedAt.getTime())
  })

  test('cannot edit items on completed or cancelled orders', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      status: 'completed'
    })

    const detail = await asUser(ws.staff, () =>
      getOrderByIdAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(detail)
    const itemId = detail.data.items[0]!.id

    const result = await asUser(ws.staff, () =>
      updateOrderItemsAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id,
        items: [{ id: itemId, quantity: 3 }]
      })
    )
    expectServerError(result, 'completed')
  })

  test('can edit quantities on pending orders', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '50.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '50.00'
      },
      status: 'pending',
      total: '50.00'
    })

    const detail = await asUser(ws.staff, () =>
      getOrderByIdAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(detail)

    const updated = await asUser(ws.staff, () =>
      updateOrderItemsAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id,
        items: [{ id: detail.data.items[0]!.id, quantity: 3 }]
      })
    )
    expectData(updated)

    const after = await asUser(ws.staff, () =>
      getOrderByIdAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(after)
    expect(after.data.items[0]!.quantity).toBe(3)
    expect(Number(after.data.total)).toBe(150)
  })

  test('activeInvoice is set while issued and cleared after void', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      },
      status: 'completed',
      total: '100.00'
    })

    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'Guest' }
      })
    )
    expectData(inv)

    const detail = await asUser(ws.staff, () =>
      getOrderByIdAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(detail)
    expect(detail.data.activeInvoice?.id).toBe(inv.data.id)

    await asUser(ws.owner, () =>
      voidInvoiceAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        voidReason: 'correction'
      })
    )

    const afterVoid = await asUser(ws.staff, () =>
      getOrderByIdAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(afterVoid)
    expect(afterVoid.data.activeInvoice).toBeNull()
  })

  test('list orders filters by status and session', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      sessionId: ops.session.id,
      status: 'pending'
    })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      sessionId: ops.session.id,
      status: 'completed'
    })

    const pending = await asUser(ws.staff, () =>
      getOrdersAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10,
        sessionId: ops.session.id,
        filters: { status: ['pending'] }
      })
    )
    expectData(pending)
    expect(pending.data[0].every(o => o.status === 'pending')).toBe(true)
    expect(pending.data[1]).toBe(1)
  })

  test('list orders filters by source', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const menuItem = {
      id: ops.menuItem.id,
      name: ops.menuItem.name,
      price: ops.menuItem.price
    }

    await fx.seedOrder(ws.restaurant, {
      menuItem,
      source: 'qr',
      status: 'pending'
    })
    await fx.seedOrder(ws.restaurant, {
      menuItem,
      source: 'staff',
      status: 'pending'
    })

    const qrOnly = await asUser(ws.staff, () =>
      getOrdersAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10,
        filters: { source: ['qr'] }
      })
    )
    expectData(qrOnly)
    expect(qrOnly.data[0]).toHaveLength(1)
    expect(qrOnly.data[0].every(o => o.source === 'qr')).toBe(true)

    const staffOnly = await asUser(ws.staff, () =>
      getOrdersAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10,
        filters: { source: ['staff'] }
      })
    )
    expectData(staffOnly)
    expect(staffOnly.data[0]).toHaveLength(1)
    expect(staffOnly.data[0][0]!.source).toBe('staff')
  })

  test('unauthenticated cannot fetch orders', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const result = await asAnonymous(() =>
      getOrdersAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10
      })
    )
    expectServerError(result, 'Unauthorized')
  })

  test('session order placement requires available menu items', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const table = await asUser(ws.owner, () =>
      upsertTableAction({
        restaurantId: ws.restaurant.id,
        name: 'X1',
        capacity: 2,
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

    const missing = await asUser(ws.staff, () =>
      createSessionOrderAction({
        restaurantId: ws.restaurant.id,
        sessionId: session.data.id,
        items: [{ menuItemId: 'menu_item_doesnotexist', quantity: 1 }]
      })
    )
    expectServerError(missing, 'no longer available')
  })

  test('completed order items cannot be edited even when actively invoiced', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '55.00' })
    // Terminal status blocks edits before the active-invoice guard runs. Invoices
    // only attach to completed orders, so this path is the real product guard.
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '55.00'
      },
      status: 'completed',
      total: '55.00'
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'Locked' }
      })
    )
    expectData(inv)

    const detail = await asUser(ws.staff, () =>
      getOrderByIdAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(detail)
    expect(detail.data.activeInvoice?.id).toBe(inv.data.id)

    expectServerError(
      await asUser(ws.staff, () =>
        updateOrderItemsAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id,
          items: [{ id: detail.data.items[0]!.id, quantity: 2 }]
        })
      ),
      'completed'
    )
  })

  test('ready → cancelled is allowed; completed is terminal', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      status: 'ready'
    })

    const cancelled = await asUser(ws.staff, () =>
      updateOrderStatusAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id,
        status: 'cancelled'
      })
    )
    expectData(cancelled)

    const detail = await asUser(ws.staff, () =>
      getOrderByIdAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(detail)
    expect(detail.data.status).toBe('cancelled')
    expect(detail.data.cancellationReason).toBeTruthy()
  })

  test('status update loses the race when another writer already moved the order', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      status: 'ready'
    })

    // Cancel wins first
    const cancelled = await asUser(ws.staff, () =>
      updateOrderStatusAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id,
        status: 'cancelled'
      })
    )
    expectData(cancelled)

    // Stale client still thinks the order is ready and tries Complete.
    // Without the optimistic status predicate this write would succeed and
    // leave status=completed with cancelledAt set, which invoices treat as billable.
    const findFirst = spyOn(db.query.salesOrdersTable, 'findFirst')
    findFirst.mockResolvedValue({
      status: 'ready',
      orderNumber: order.orderNumber
    } as Awaited<ReturnType<typeof findFirst>>)

    try {
      const complete = await asUser(ws.staff, () =>
        updateOrderStatusAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id,
          status: 'completed'
        })
      )
      expectServerError(complete, 'status changed')
    } finally {
      findFirst.mockRestore()
    }

    const [row] = await db
      .select({
        status: salesOrdersTable.status,
        cancelledAt: salesOrdersTable.cancelledAt,
        cancellationReason: salesOrdersTable.cancellationReason
      })
      .from(salesOrdersTable)
      .where(eq(salesOrdersTable.id, order.id))

    expect(row?.status).toBe('cancelled')
    expect(row?.cancelledAt).toBeTruthy()
    expect(row?.cancellationReason).toBeTruthy()
  })

  test('concurrent complete and cancel on a ready order leave a consistent terminal state', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      status: 'ready'
    })

    const [completeResult, cancelResult] = await Promise.all([
      asUser(ws.staff, () =>
        updateOrderStatusAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id,
          status: 'completed'
        })
      ),
      asUser(ws.admin, () =>
        updateOrderStatusAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id,
          status: 'cancelled'
        })
      )
    ])

    const successes = [completeResult, cancelResult].filter(r => r?.data)
    expect(successes).toHaveLength(1)

    const [row] = await db
      .select({
        status: salesOrdersTable.status,
        cancelledAt: salesOrdersTable.cancelledAt,
        cancellationReason: salesOrdersTable.cancellationReason
      })
      .from(salesOrdersTable)
      .where(eq(salesOrdersTable.id, order.id))

    if (row?.status === 'completed') {
      // Complete won: must not carry cancel metadata from a lost cancel write
      expect(row.cancelledAt).toBeNull()
      expect(row.cancellationReason).toBeNull()
    } else {
      expect(row?.status).toBe('cancelled')
      expect(row?.cancelledAt).toBeTruthy()
      expect(row?.cancellationReason).toBeTruthy()
    }
  })

  test('cannot remove all items from a pending order', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '40.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '40.00'
      },
      status: 'pending',
      total: '40.00'
    })

    const detail = await asUser(ws.staff, () =>
      getOrderByIdAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(detail)

    expectServerError(
      await asUser(ws.staff, () =>
        updateOrderItemsAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id,
          items: [{ id: detail.data.items[0]!.id, quantity: 0 }]
        })
      ),
      'Cannot remove all items'
    )
  })

  test('outsider and anonymous cannot mutate orders', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      status: 'pending'
    })

    expectServerError(
      await asUser(other.staff, () =>
        updateOrderStatusAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id,
          status: 'preparing'
        })
      )
    )

    expectServerError(
      await asAnonymous(() =>
        updateOrderStatusAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id,
          status: 'preparing'
        })
      ),
      'Unauthorized'
    )

    expectServerError(
      await asUser(other.owner, () =>
        getOrderByIdAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id
        })
      )
    )
  })

  test('editing quantities recalculates order totals inside transaction', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '25.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '25.00'
      },
      status: 'preparing',
      total: '25.00'
    })

    const detail = await asUser(ws.staff, () =>
      getOrderByIdAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(detail)

    expectData(
      await asUser(ws.staff, () =>
        updateOrderItemsAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id,
          items: [{ id: detail.data.items[0]!.id, quantity: 4 }]
        })
      )
    )

    const after = await asUser(ws.staff, () =>
      getOrderByIdAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(after)
    expect(after.data.items[0]!.quantity).toBe(4)
    expect(Number(after.data.items[0]!.subtotal)).toBe(100)
    expect(Number(after.data.total)).toBe(100)
    expect(Number(after.data.itemSubtotal)).toBe(100)
  })

  test('invalid status skip pending → ready is rejected', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      status: 'pending'
    })

    expectServerError(
      await asUser(ws.staff, () =>
        updateOrderStatusAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id,
          status: 'ready'
        })
      ),
      'Cannot change order status'
    )
  })
})

describe('orders security (IDOR, auth, scoping)', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('IDOR: cannot read or mutate foreign order with own restaurantId', async () => {
    const victim = await fx.workspace({ plan: 'pro' })
    const attacker = await fx.workspace({ plan: 'pro' })
    const vOps = await fx.ops(victim.restaurant)
    const aOps = await fx.ops(attacker.restaurant)

    const victimOrder = await fx.seedOrder(victim.restaurant, {
      menuItem: {
        id: vOps.menuItem.id,
        name: vOps.menuItem.name,
        price: vOps.menuItem.price
      },
      status: 'pending'
    })

    expectServerError(
      await asUser(attacker.staff, () =>
        getOrderByIdAction({
          orderId: victimOrder.id,
          restaurantId: attacker.restaurant.id
        })
      ),
      'not found'
    )
    expectServerError(
      await asUser(attacker.staff, () =>
        updateOrderStatusAction({
          orderId: victimOrder.id,
          restaurantId: attacker.restaurant.id,
          status: 'preparing'
        })
      ),
      'not found'
    )

    const still = await asUser(victim.staff, () =>
      getOrderByIdAction({
        orderId: victimOrder.id,
        restaurantId: victim.restaurant.id
      })
    )
    expectData(still)
    expect(still.data.status).toBe('pending')

    const attackerOrder = await fx.seedOrder(attacker.restaurant, {
      menuItem: {
        id: aOps.menuItem.id,
        name: aOps.menuItem.name,
        price: aOps.menuItem.price
      },
      status: 'pending'
    })
    const attackerDetail = await asUser(attacker.staff, () =>
      getOrderByIdAction({
        orderId: attackerOrder.id,
        restaurantId: attacker.restaurant.id
      })
    )
    expectData(attackerDetail)
    expectServerError(
      await asUser(attacker.staff, () =>
        updateOrderItemsAction({
          orderId: victimOrder.id,
          restaurantId: attacker.restaurant.id,
          items: [{ id: attackerDetail.data.items[0]!.id, quantity: 9 }]
        })
      ),
      'not found'
    )
  })

  test('list orders never includes another restaurant rows', async () => {
    const a = await fx.workspace({ plan: 'pro' })
    const b = await fx.workspace({ plan: 'pro' })
    const aOps = await fx.ops(a.restaurant)
    const bOps = await fx.ops(b.restaurant)
    const aOrder = await fx.seedOrder(a.restaurant, {
      menuItem: {
        id: aOps.menuItem.id,
        name: aOps.menuItem.name,
        price: aOps.menuItem.price
      },
      customerName: 'Only A'
    })
    const bOrder = await fx.seedOrder(b.restaurant, {
      menuItem: {
        id: bOps.menuItem.id,
        name: bOps.menuItem.name,
        price: bOps.menuItem.price
      },
      customerName: 'Only B'
    })

    const list = await asUser(a.staff, () =>
      getOrdersAction({ restaurantId: a.restaurant.id, page: 1, limit: 50 })
    )
    expectData(list)
    expect(list.data[0].some(o => o.id === aOrder.id)).toBe(true)
    expect(list.data[0].some(o => o.id === bOrder.id)).toBe(false)
    expect(list.data[0].some(o => o.customerName === 'Only B')).toBe(false)
  })

  test('anonymous cannot list or update orders', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      status: 'pending'
    })
    expectServerError(
      await asAnonymous(() =>
        getOrdersAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 10
        })
      ),
      'Unauthorized'
    )
    expectServerError(
      await asAnonymous(() =>
        updateOrderStatusAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id,
          status: 'preparing'
        })
      ),
      'Unauthorized'
    )
  })

  test('updateOrderItems refuses line ids that are not on the order', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '50.00' })
    const target = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '50.00'
      },
      status: 'pending',
      total: '50.00'
    })
    const other = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '50.00'
      },
      status: 'pending',
      total: '50.00'
    })

    const targetDetail = await asUser(ws.staff, () =>
      getOrderByIdAction({
        orderId: target.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(targetDetail)
    const otherDetail = await asUser(ws.staff, () =>
      getOrderByIdAction({
        orderId: other.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(otherDetail)

    const targetItemId = targetDetail.data.items[0]!.id
    const foreignItemId = otherDetail.data.items[0]!.id

    // A line of another order, and a line of nothing at all. Both name a row
    // this order does not own, so the whole edit is refused rather than
    // partly applied under a reported success.
    for (const id of [foreignItemId, 'sales_order_item_nope']) {
      expectServerError(
        await asUser(ws.staff, () =>
          updateOrderItemsAction({
            orderId: target.id,
            restaurantId: ws.restaurant.id,
            items: [{ id, quantity: 9 }]
          })
        ),
        'not on this order'
      )
      expectServerError(
        await asUser(ws.staff, () =>
          updateOrderItemsAction({
            orderId: target.id,
            restaurantId: ws.restaurant.id,
            items: [
              { id: targetItemId, quantity: 2 },
              { id, quantity: 0 }
            ]
          })
        ),
        'not on this order'
      )
    }

    // Neither order moved: not the one that was addressed, not the one whose
    // line id was borrowed.
    for (const [order, itemId] of [
      [target, targetItemId],
      [other, foreignItemId]
    ] as const) {
      const after = await asUser(ws.staff, () =>
        getOrderByIdAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id
        })
      )
      expectData(after)
      expect(after.data.items).toHaveLength(1)
      expect(after.data.items[0]!.id).toBe(itemId)
      expect(after.data.items[0]!.quantity).toBe(1)
      expect(Number(after.data.total)).toBe(50)
    }
  })
})

describe('orders search, filters, and invoice locks', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('order search treats % and _ as literals, not SQL wildcards', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)

    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      status: 'pending',
      customerName: '100%_Off Guest'
    })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      status: 'pending',
      customerName: 'Normal Guest'
    })

    const wildcardOnly = await asUser(ws.staff, () =>
      getOrdersAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20,
        search: '%'
      })
    )
    expectData(wildcardOnly)
    // A literal % must not match every row the way ILIKE wildcards would.
    expect(wildcardOnly.data[0].every(o => o.customerName?.includes('%'))).toBe(
      true
    )
    expect(
      wildcardOnly.data[0].some(o => o.customerName === 'Normal Guest')
    ).toBe(false)

    const underscore = await asUser(ws.staff, () =>
      getOrdersAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20,
        search: '100%_Off'
      })
    )
    expectData(underscore)
    expect(
      underscore.data[0].some(o => o.customerName === '100%_Off Guest')
    ).toBe(true)
  })

  test('foreign sessionId under own restaurantId returns no rows', async () => {
    const a = await fx.workspace({ plan: 'pro' })
    const b = await fx.workspace({ plan: 'pro' })
    const aOps = await fx.ops(a.restaurant)
    const bOps = await fx.ops(b.restaurant)

    await fx.seedOrder(a.restaurant, {
      menuItem: {
        id: aOps.menuItem.id,
        name: aOps.menuItem.name,
        price: aOps.menuItem.price
      },
      sessionId: aOps.session.id,
      status: 'pending'
    })
    await fx.seedOrder(b.restaurant, {
      menuItem: {
        id: bOps.menuItem.id,
        name: bOps.menuItem.name,
        price: bOps.menuItem.price
      },
      sessionId: bOps.session.id,
      status: 'pending'
    })

    // Attacker is a member of A and passes B's sessionId with A's restaurantId.
    const list = await asUser(a.staff, () =>
      getOrdersAction({
        restaurantId: a.restaurant.id,
        page: 1,
        limit: 50,
        sessionId: bOps.session.id
      })
    )
    expectData(list)
    expect(list.data[0]).toHaveLength(0)
    expect(list.data[1]).toBe(0)
  })

  test('cannot cancel or edit a non-terminal order on an active invoice', async () => {
    // Normal invoicing only attaches completed (terminal) orders. This seeds a
    // pending order onto an issued invoice to prove the active-invoice guard.
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '80.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '80.00'
      },
      status: 'pending',
      total: '80.00'
    })

    const r = ws.restaurant
    const [invoice] = await db
      .insert(invoicesTable)
      .values({
        restaurantId: r.id,
        status: 'issued',
        settlementStatus: 'unpaid',
        refundStatus: 'none',
        customerName: 'Forced',
        restaurantName: r.name,
        restaurantPhone: r.phone,
        restaurantEmail: r.email,
        restaurantGstin: r.gstin,
        restaurantPan: r.pan,
        restaurantAddressLine1: r.addressLine1,
        restaurantAddressLine2: r.addressLine2,
        restaurantCity: r.city,
        restaurantState: r.state,
        restaurantPostalCode: r.postalCode,
        restaurantCountry: r.country,
        currencyCode: r.currencyCode,
        itemSubtotal: '80.00',
        itemTotalDiscount: '0',
        itemTotalTax: '0',
        subTotal: '80.00',
        totalDiscount: '0',
        totalTax: '0',
        total: '80.00',
        amountPaid: '0',
        amountRefunded: '0'
      })
      .returning({ id: invoicesTable.id })
    if (!invoice) throw new Error('Failed to seed invoice')

    await db.insert(invoiceOrdersTable).values({
      invoiceId: invoice.id,
      salesOrderId: order.id
    })

    expectServerError(
      await asUser(ws.staff, () =>
        updateOrderStatusAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id,
          status: 'cancelled'
        })
      ),
      'active invoice'
    )

    const detail = await asUser(ws.staff, () =>
      getOrderByIdAction({
        orderId: order.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(detail)
    const itemId = detail.data.items[0]!.id

    expectServerError(
      await asUser(ws.staff, () =>
        updateOrderItemsAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id,
          items: [{ id: itemId, quantity: 2 }]
        })
      ),
      'active invoice'
    )
  })

  test('updateOrderItems rejects an empty items array', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      status: 'pending'
    })

    expectValidationError(
      await asUser(ws.staff, () =>
        updateOrderItemsAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id,
          items: []
        })
      )
    )
  })

  test('platform admin without membership cannot read or mutate restaurant orders', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      status: 'pending'
    })
    const platformAdmin = await fx.platformUser('admin')

    expectServerError(
      await asUser(platformAdmin, () =>
        getOrdersAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 10
        })
      )
    )
    expectServerError(
      await asUser(platformAdmin, () =>
        updateOrderStatusAction({
          orderId: order.id,
          restaurantId: ws.restaurant.id,
          status: 'preparing'
        })
      )
    )
  })

  test('source filter rejects more than MAX_FILTER_VALUES entries', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.staff, () =>
        getOrdersAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 20,
          filters: {
            source: Array.from(
              { length: MAX_FILTER_VALUES + 1 },
              () => 'qr' as const
            )
          }
        })
      )
    )
  })

  test('status filter rejects more than MAX_FILTER_VALUES entries', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.staff, () =>
        getOrdersAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 20,
          filters: {
            status: Array.from(
              { length: MAX_FILTER_VALUES + 1 },
              () => 'pending' as const
            )
          }
        })
      )
    )
  })
})
