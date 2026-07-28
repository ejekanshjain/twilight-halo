import { afterEach, describe, expect, test } from 'bun:test'
import {
  addSupportTicketMessageAction,
  createSupportTicketAction,
  getAdminSupportTicketsAction,
  getMyAccountSupportTicketsAction,
  getRestaurantSupportTicketsAction,
  getSupportTicketDetailsAction,
  getSupportTicketRestaurantsAction,
  updateSupportTicketStatusAction
} from '~/app/actions/support-tickets'
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  Fixtures
} from '../helpers'

describe('restaurant support tickets', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('manager can raise a ticket, list it, and reply', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const created = await asUser(ws.owner, () =>
      createSupportTicketAction({
        restaurantId: ws.restaurant.id,
        subject: 'POS printer offline',
        priority: 'high',
        message: 'Kitchen printer stopped responding after update.'
      })
    )
    expectData(created)
    expect(created.data.subject).toBe('POS printer offline')
    expect(created.data.status).toBe('open')
    expect(created.data.restaurantId).toBe(ws.restaurant.id)
    expect(created.data.ticketNumber).toBeTruthy()

    const list = await asUser(ws.owner, () =>
      getRestaurantSupportTicketsAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20
      })
    )
    expectData(list)
    const listed = list.data[0].find(t => t.id === created.data.id)
    expect(listed).toBeTruthy()
    expect(listed!.restaurantName).toBe(ws.restaurant.name)

    const details = await asUser(ws.owner, () =>
      getSupportTicketDetailsAction({ ticketId: created.data.id })
    )
    expectData(details)
    expect(details.data.messages.length).toBe(1)
    expect(details.data.messages[0]!.message).toContain('Kitchen printer')

    const reply = await asUser(ws.owner, () =>
      addSupportTicketMessageAction({
        ticketId: created.data.id,
        message: 'Still broken this morning.'
      })
    )
    expectData<NonNullable<(typeof reply)['data']>>(reply)

    const after = await asUser(ws.owner, () =>
      getSupportTicketDetailsAction({ ticketId: created.data.id })
    )
    expectData(after)
    expect(after.data.messages.length).toBe(2)
  })

  test('every manager of the restaurant shares one queue', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    // Raised by the admin, not the owner.
    const raised = await asUser(ws.admin, () =>
      createSupportTicketAction({
        restaurantId: ws.restaurant.id,
        subject: 'Raised by the admin',
        priority: 'medium',
        message: 'Body'
      })
    )
    expectData(raised)

    // The owner sees it and can reply, even though they did not raise it.
    const ownerList = await asUser(ws.owner, () =>
      getRestaurantSupportTicketsAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 50
      })
    )
    expectData(ownerList)
    expect(ownerList.data[0].some(t => t.id === raised.data.id)).toBe(true)

    expectData(
      await asUser(ws.owner, () =>
        addSupportTicketMessageAction({
          ticketId: raised.data.id,
          message: 'Owner picking this up.'
        })
      )
    )

    // And the reverse: the admin sees a ticket the owner raised.
    const byOwner = await asUser(ws.owner, () =>
      createSupportTicketAction({
        restaurantId: ws.restaurant.id,
        subject: 'Raised by the owner',
        priority: 'low',
        message: 'Body'
      })
    )
    expectData(byOwner)

    const adminList = await asUser(ws.admin, () =>
      getRestaurantSupportTicketsAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 50
      })
    )
    expectData(adminList)
    expect(adminList.data[0].some(t => t.id === byOwner.data.id)).toBe(true)
  })

  test('staff are locked out of the restaurant queue but keep account support', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const ticket = await asUser(ws.owner, () =>
      createSupportTicketAction({
        restaurantId: ws.restaurant.id,
        subject: 'Manager only',
        priority: 'medium',
        message: 'Body'
      })
    )
    expectData(ticket)

    expectServerError(
      await asUser(ws.staff, () =>
        createSupportTicketAction({
          restaurantId: ws.restaurant.id,
          subject: 'Staff attempt',
          priority: 'low',
          message: 'Body'
        })
      ),
      'permission'
    )
    // But a staff member may still raise a ticket about their own account.
    const own = await asUser(ws.staff, () =>
      createSupportTicketAction({
        subject: 'Cannot sign in on my phone',
        priority: 'low',
        message: 'Body'
      })
    )
    expectData(own)
    expect(own.data.restaurantId).toBeNull()
    expectData(
      await asUser(ws.staff, () =>
        getSupportTicketDetailsAction({ ticketId: own.data.id })
      )
    )
    // It does not leak into the restaurant queue the managers read.
    const managerQueue = await asUser(ws.owner, () =>
      getRestaurantSupportTicketsAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 50
      })
    )
    expectData(managerQueue)
    expect(managerQueue.data[0].some(t => t.id === own.data.id)).toBe(false)
    expectServerError(
      await asUser(ws.owner, () =>
        getSupportTicketDetailsAction({ ticketId: own.data.id })
      ),
      'permission'
    )

    expectServerError(
      await asUser(ws.staff, () =>
        getRestaurantSupportTicketsAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 20
        })
      ),
      'permission'
    )
    expectServerError(
      await asUser(ws.staff, () =>
        getSupportTicketDetailsAction({ ticketId: ticket.data.id })
      ),
      'permission'
    )
    expectServerError(
      await asUser(ws.staff, () =>
        addSupportTicketMessageAction({
          ticketId: ticket.data.id,
          message: 'Staff reply'
        })
      ),
      'permission'
    )
  })

  test('tickets are scoped to their restaurant', async () => {
    const a = await fx.workspace({ plan: 'pro' })
    const b = await fx.workspace({ plan: 'pro' })

    const ticketA = await asUser(a.owner, () =>
      createSupportTicketAction({
        restaurantId: a.restaurant.id,
        subject: 'Ticket A only',
        priority: 'low',
        message: 'Body A'
      })
    )
    expectData(ticketA)

    const ticketB = await asUser(b.owner, () =>
      createSupportTicketAction({
        restaurantId: b.restaurant.id,
        subject: 'Ticket B only',
        priority: 'medium',
        message: 'Body B'
      })
    )
    expectData(ticketB)

    const listA = await asUser(a.owner, () =>
      getRestaurantSupportTicketsAction({
        restaurantId: a.restaurant.id,
        page: 1,
        limit: 50
      })
    )
    expectData(listA)
    expect(listA.data[0].some(t => t.id === ticketA.data.id)).toBe(true)
    expect(listA.data[0].some(t => t.id === ticketB.data.id)).toBe(false)

    // Cannot list another restaurant's queue, or read one of its tickets.
    expectServerError(
      await asUser(a.owner, () =>
        getRestaurantSupportTicketsAction({
          restaurantId: b.restaurant.id,
          page: 1,
          limit: 50
        })
      ),
      'permission'
    )
    expectServerError(
      await asUser(a.owner, () =>
        getSupportTicketDetailsAction({ ticketId: ticketB.data.id })
      ),
      'permission'
    )
    expectServerError(
      await asUser(a.owner, () =>
        addSupportTicketMessageAction({
          ticketId: ticketB.data.id,
          message: 'Injected'
        })
      ),
      'permission'
    )
    // Raising a ticket against someone else's restaurant is refused too.
    expectServerError(
      await asUser(a.owner, () =>
        createSupportTicketAction({
          restaurantId: b.restaurant.id,
          subject: 'Cross tenant',
          priority: 'low',
          message: 'Body'
        })
      ),
      'permission'
    )
  })

  test('customer cannot message a resolved ticket or change status', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const admin = await fx.platformUser('admin')

    const ticket = await asUser(ws.admin, () =>
      createSupportTicketAction({
        restaurantId: ws.restaurant.id,
        subject: 'Billing question',
        priority: 'medium',
        message: 'Need invoice copy'
      })
    )
    expectData(ticket)

    expectServerError(
      await asUser(ws.owner, () =>
        updateSupportTicketStatusAction({
          ticketId: ticket.data.id,
          status: 'resolved'
        })
      ),
      'permission'
    )

    expectData(
      await asUser(admin, () =>
        updateSupportTicketStatusAction({
          ticketId: ticket.data.id,
          status: 'resolved'
        })
      )
    )

    expectServerError(
      await asUser(ws.owner, () =>
        addSupportTicketMessageAction({
          ticketId: ticket.data.id,
          message: 'More info after resolve'
        })
      ),
      'Resolved or closed'
    )
  })

  test('anonymous is refused by every support action', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ticket = await asUser(ws.owner, () =>
      createSupportTicketAction({
        restaurantId: ws.restaurant.id,
        subject: 'Seeded',
        priority: 'low',
        message: 'Body'
      })
    )
    expectData(ticket)

    // Every entry point, so a new one cannot quietly ship unauthenticated.
    const calls: Array<() => Promise<{ serverError?: string } | undefined>> = [
      () =>
        createSupportTicketAction({
          restaurantId: ws.restaurant.id,
          subject: 'Nope',
          priority: 'low',
          message: 'Should fail'
        }),
      () =>
        createSupportTicketAction({
          subject: 'Nope, account level',
          priority: 'low',
          message: 'Should fail'
        }),
      () =>
        getRestaurantSupportTicketsAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 10
        }),
      () => getMyAccountSupportTicketsAction({ page: 1, limit: 10 }),
      () => getAdminSupportTicketsAction({ page: 1, limit: 10 }),
      () => getSupportTicketRestaurantsAction({ page: 1, limit: 10 }),
      () => getSupportTicketDetailsAction({ ticketId: ticket.data.id }),
      () =>
        addSupportTicketMessageAction({
          ticketId: ticket.data.id,
          message: 'Injected'
        }),
      () =>
        updateSupportTicketStatusAction({
          ticketId: ticket.data.id,
          status: 'closed'
        })
    ]

    for (const call of calls) {
      expectServerError(await asAnonymous(call), 'Unauthorized')
    }
  })

  test('restaurant users cannot reach the platform-wide actions', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    // getSupportTicketRestaurantsAction returns every restaurant that has a
    // ticket, so a leak here would enumerate the platform's customer list.
    for (const user of [ws.owner, ws.admin, ws.staff]) {
      expectServerError(
        await asUser(user, () =>
          getAdminSupportTicketsAction({ page: 1, limit: 20 })
        ),
        'permission'
      )
      expectServerError(
        await asUser(user, () =>
          getSupportTicketRestaurantsAction({ page: 1, limit: 20 })
        ),
        'permission'
      )
    }

    // Status is a support-team control, not a customer one, at every role.
    const ticket = await asUser(ws.owner, () =>
      createSupportTicketAction({
        restaurantId: ws.restaurant.id,
        subject: 'Status control',
        priority: 'low',
        message: 'Body'
      })
    )
    expectData(ticket)
    for (const user of [ws.owner, ws.admin, ws.staff]) {
      expectServerError(
        await asUser(user, () =>
          updateSupportTicketStatusAction({
            ticketId: ticket.data.id,
            status: 'closed'
          })
        ),
        'permission'
      )
    }
  })

  test('the account queue holds nothing but the caller own account tickets', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })

    const mine = await asUser(ws.owner, () =>
      createSupportTicketAction({
        subject: 'Mine, account level',
        priority: 'low',
        message: 'Body'
      })
    )
    expectData(mine)

    // Three things that must never appear in it.
    const theirAccountTicket = await asUser(other.owner, () =>
      createSupportTicketAction({
        subject: 'Theirs, account level',
        priority: 'low',
        message: 'Body'
      })
    )
    expectData(theirAccountTicket)
    const myRestaurantTicket = await asUser(ws.owner, () =>
      createSupportTicketAction({
        restaurantId: ws.restaurant.id,
        subject: 'Mine, restaurant level',
        priority: 'low',
        message: 'Body'
      })
    )
    expectData(myRestaurantTicket)
    const theirRestaurantTicket = await asUser(other.owner, () =>
      createSupportTicketAction({
        restaurantId: other.restaurant.id,
        subject: 'Theirs, restaurant level',
        priority: 'low',
        message: 'Body'
      })
    )
    expectData(theirRestaurantTicket)

    const queue = await asUser(ws.owner, () =>
      getMyAccountSupportTicketsAction({ page: 1, limit: 100 })
    )
    expectData(queue)
    const ids = queue.data[0].map(t => t.id)
    expect(ids).toContain(mine.data.id)
    expect(ids).not.toContain(theirAccountTicket.data.id)
    expect(ids).not.toContain(myRestaurantTicket.data.id)
    expect(ids).not.toContain(theirRestaurantTicket.data.id)
    // Every row is genuinely restaurant-less, not merely filtered by id.
    expect(queue.data[0].every(t => t.restaurantId === null)).toBe(true)
  })

  test('platform admin can work an account ticket end to end', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const admin = await fx.platformUser('admin')

    const ticket = await asUser(ws.staff, () =>
      createSupportTicketAction({
        subject: 'Locked out of my account',
        priority: 'urgent',
        message: 'Cannot sign in'
      })
    )
    expectData(ticket)

    // Admins reach account tickets even though no restaurant grants access.
    const details = await asUser(admin, () =>
      getSupportTicketDetailsAction({ ticketId: ticket.data.id })
    )
    expectData(details)
    expect(details.data.ticket.restaurantId).toBeNull()
    expect(details.data.ticket.restaurantName).toBeNull()

    const reply = await asUser(admin, () =>
      addSupportTicketMessageAction({
        ticketId: ticket.data.id,
        message: 'Reset link sent.'
      })
    )
    expectData<NonNullable<(typeof reply)['data']>>(reply)
    expect(reply.data.isAdmin).toBe(true)

    const afterReply = await asUser(ws.staff, () =>
      getSupportTicketDetailsAction({ ticketId: ticket.data.id })
    )
    expectData(afterReply)
    expect(afterReply.data.ticket.status).toBe('waiting_customer')

    expectData(
      await asUser(admin, () =>
        updateSupportTicketStatusAction({
          ticketId: ticket.data.id,
          status: 'resolved'
        })
      )
    )
    expectServerError(
      await asUser(ws.staff, () =>
        addSupportTicketMessageAction({
          ticketId: ticket.data.id,
          message: 'One more thing'
        })
      ),
      'Resolved or closed'
    )
  })

  test('platform admin sees every restaurant and can filter by one', async () => {
    const a = await fx.workspace({ plan: 'pro' })
    const b = await fx.workspace({ plan: 'pro' })
    const admin = await fx.platformUser('admin')

    const ticketA = await asUser(a.owner, () =>
      createSupportTicketAction({
        restaurantId: a.restaurant.id,
        subject: 'From A',
        priority: 'urgent',
        message: 'Help'
      })
    )
    expectData(ticketA)
    const ticketB = await asUser(b.owner, () =>
      createSupportTicketAction({
        restaurantId: b.restaurant.id,
        subject: 'From B',
        priority: 'low',
        message: 'Help'
      })
    )
    expectData(ticketB)

    // A restaurant owner cannot reach the platform queue.
    expectServerError(
      await asUser(a.owner, () =>
        getAdminSupportTicketsAction({ page: 1, limit: 20 })
      ),
      'permission'
    )

    const all = await asUser(admin, () =>
      getAdminSupportTicketsAction({ page: 1, limit: 100 })
    )
    expectData(all)
    expect(all.data[0].some(t => t.id === ticketA.data.id)).toBe(true)
    expect(all.data[0].some(t => t.id === ticketB.data.id)).toBe(true)
    // The restaurant each ticket belongs to is visible, which is the whole
    // point of the column.
    expect(
      all.data[0].find(t => t.id === ticketA.data.id)!.restaurantName
    ).toBe(a.restaurant.name)

    const onlyA = await asUser(admin, () =>
      getAdminSupportTicketsAction({
        page: 1,
        limit: 100,
        filters: { restaurantId: [a.restaurant.id] }
      })
    )
    expectData(onlyA)
    expect(onlyA.data[0].some(t => t.id === ticketA.data.id)).toBe(true)
    expect(onlyA.data[0].some(t => t.id === ticketB.data.id)).toBe(false)

    const options = await asUser(admin, () =>
      getSupportTicketRestaurantsAction({ page: 1, limit: 50 })
    )
    expectData(options)
    expect(options.data.some(o => o.value === a.restaurant.id)).toBe(true)
    expect(options.data.some(o => o.value === b.restaurant.id)).toBe(true)
  })

  test('account tickets belong to their author alone', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })

    const mine = await asUser(ws.owner, () =>
      createSupportTicketAction({
        subject: 'Billing on my account',
        priority: 'medium',
        message: 'Charged twice'
      })
    )
    expectData(mine)
    expect(mine.data.restaurantId).toBeNull()

    const queue = await asUser(ws.owner, () =>
      getMyAccountSupportTicketsAction({ page: 1, limit: 50 })
    )
    expectData(queue)
    expect(queue.data[0].some(t => t.id === mine.data.id)).toBe(true)

    // A restaurant ticket by the same author stays out of the account queue,
    // so each ticket appears in exactly one list.
    const restaurantTicket = await asUser(ws.owner, () =>
      createSupportTicketAction({
        restaurantId: ws.restaurant.id,
        subject: 'About the restaurant',
        priority: 'low',
        message: 'Body'
      })
    )
    expectData(restaurantTicket)
    const queueAgain = await asUser(ws.owner, () =>
      getMyAccountSupportTicketsAction({ page: 1, limit: 50 })
    )
    expectData(queueAgain)
    expect(
      queueAgain.data[0].some(t => t.id === restaurantTicket.data.id)
    ).toBe(false)

    // Nobody else reaches it, and it is not in anyone else's account queue.
    expectServerError(
      await asUser(other.owner, () =>
        getSupportTicketDetailsAction({ ticketId: mine.data.id })
      ),
      'permission'
    )
    expectServerError(
      await asUser(other.owner, () =>
        addSupportTicketMessageAction({
          ticketId: mine.data.id,
          message: 'Injected'
        })
      ),
      'permission'
    )
    const otherQueue = await asUser(other.owner, () =>
      getMyAccountSupportTicketsAction({ page: 1, limit: 50 })
    )
    expectData(otherQueue)
    expect(otherQueue.data[0].some(t => t.id === mine.data.id)).toBe(false)

    // The author still gets the normal conversation flow.
    expectData(
      await asUser(ws.owner, () =>
        addSupportTicketMessageAction({
          ticketId: mine.data.id,
          message: 'Any update?'
        })
      )
    )
  })

  test('a blank restaurantId cannot masquerade as a restaurant ticket', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const created = await asUser(ws.staff, () =>
      createSupportTicketAction({
        restaurantId: '',
        subject: 'Blank scope',
        priority: 'low',
        message: 'Body'
      })
    )
    expectData(created)
    expect(created.data.restaurantId).toBeNull()
  })

  test('platform admin can filter down to account tickets', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const admin = await fx.platformUser('admin')

    const accountTicket = await asUser(ws.owner, () =>
      createSupportTicketAction({
        subject: 'Account level',
        priority: 'low',
        message: 'Body'
      })
    )
    expectData(accountTicket)
    const restaurantTicket = await asUser(ws.owner, () =>
      createSupportTicketAction({
        restaurantId: ws.restaurant.id,
        subject: 'Restaurant level',
        priority: 'low',
        message: 'Body'
      })
    )
    expectData(restaurantTicket)

    // Unfiltered, the platform queue carries both kinds.
    const unfiltered = await asUser(admin, () =>
      getAdminSupportTicketsAction({ page: 1, limit: 100 })
    )
    expectData(unfiltered)
    expect(unfiltered.data[0].some(t => t.id === accountTicket.data.id)).toBe(
      true
    )
    expect(
      unfiltered.data[0].some(t => t.id === restaurantTicket.data.id)
    ).toBe(true)
    expect(
      unfiltered.data[0].find(t => t.id === accountTicket.data.id)!
        .restaurantName
    ).toBeNull()

    // Filtering to the restaurant must drop the account ticket.
    const onlyRestaurant = await asUser(admin, () =>
      getAdminSupportTicketsAction({
        page: 1,
        limit: 100,
        filters: { restaurantId: [ws.restaurant.id] }
      })
    )
    expectData(onlyRestaurant)
    expect(
      onlyRestaurant.data[0].some(t => t.id === restaurantTicket.data.id)
    ).toBe(true)
    expect(
      onlyRestaurant.data[0].some(t => t.id === accountTicket.data.id)
    ).toBe(false)

    // Search joins the restaurant name, which is NULL for account tickets.
    // A subject match still has to find them.
    const searched = await asUser(admin, () =>
      getAdminSupportTicketsAction({
        page: 1,
        limit: 100,
        search: 'Account level'
      })
    )
    expectData(searched)
    expect(searched.data[0].some(t => t.id === accountTicket.data.id)).toBe(
      true
    )

    const onlyAccount = await asUser(admin, () =>
      getAdminSupportTicketsAction({
        page: 1,
        limit: 100,
        filters: { restaurantId: ['account'] }
      })
    )
    expectData(onlyAccount)
    expect(onlyAccount.data[0].some(t => t.id === accountTicket.data.id)).toBe(
      true
    )
    expect(
      onlyAccount.data[0].some(t => t.id === restaurantTicket.data.id)
    ).toBe(false)

    // Both buckets at once returns both tickets.
    const both = await asUser(admin, () =>
      getAdminSupportTicketsAction({
        page: 1,
        limit: 100,
        filters: { restaurantId: ['account', ws.restaurant.id] }
      })
    )
    expectData(both)
    expect(both.data[0].some(t => t.id === accountTicket.data.id)).toBe(true)
    expect(both.data[0].some(t => t.id === restaurantTicket.data.id)).toBe(true)

    // And the account bucket is offered as a filter option.
    const options = await asUser(admin, () =>
      getSupportTicketRestaurantsAction({ page: 1, limit: 50 })
    )
    expectData(options)
    expect(options.data.some(o => o.value === 'account')).toBe(true)
  })

  test('customer reply after an admin response moves the ticket back to in_progress', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const admin = await fx.platformUser('admin')

    const ticket = await asUser(ws.owner, () =>
      createSupportTicketAction({
        restaurantId: ws.restaurant.id,
        subject: 'Status flow',
        priority: 'medium',
        message: 'First message'
      })
    )
    expectData(ticket)

    await asUser(admin, () =>
      addSupportTicketMessageAction({
        ticketId: ticket.data.id,
        message: 'Admin reply'
      })
    )

    const waiting = await asUser(ws.owner, () =>
      getSupportTicketDetailsAction({ ticketId: ticket.data.id })
    )
    expectData(waiting)
    expect(waiting.data.ticket.status).toBe('waiting_customer')

    expectData(
      await asUser(ws.owner, () =>
        addSupportTicketMessageAction({
          ticketId: ticket.data.id,
          message: 'Customer follow-up'
        })
      )
    )

    const after = await asUser(ws.owner, () =>
      getSupportTicketDetailsAction({ ticketId: ticket.data.id })
    )
    expectData(after)
    expect(after.data.ticket.status).toBe('in_progress')
  })
})
