import { afterEach, describe, expect, test } from 'bun:test'
import {
  addSupportTicketMessageAction,
  createSupportTicketAction,
  getAdminSupportTicketsAction,
  getMySupportTicketsAction,
  getSupportTicketDetailsAction,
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

  test('member can create a ticket, list it, and reply', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const created = await asUser(ws.owner, () =>
      createSupportTicketAction({
        subject: 'POS printer offline',
        priority: 'high',
        message: 'Kitchen printer stopped responding after update.'
      })
    )
    expectData(created)
    expect(created.data.subject).toBe('POS printer offline')
    expect(created.data.status).toBe('open')
    expect(created.data.ticketNumber).toBeTruthy()

    const list = await asUser(ws.owner, () =>
      getMySupportTicketsAction({ page: 1, limit: 20 })
    )
    expectData(list)
    expect(list.data[0].some(t => t.id === created.data.id)).toBe(true)

    const details = await asUser(ws.owner, () =>
      getSupportTicketDetailsAction(created.data.id)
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
    expect(reply.data.message).toContain('Still broken')

    const after = await asUser(ws.owner, () =>
      getSupportTicketDetailsAction(created.data.id)
    )
    expectData(after)
    expect(after.data.messages.length).toBe(2)
  })

  test('user only sees own tickets (scoping)', async () => {
    const a = await fx.workspace({ plan: 'pro' })
    const b = await fx.workspace({ plan: 'pro' })

    const ticketA = await asUser(a.owner, () =>
      createSupportTicketAction({
        subject: 'Ticket A only',
        priority: 'low',
        message: 'Body A'
      })
    )
    expectData(ticketA)

    const ticketB = await asUser(b.owner, () =>
      createSupportTicketAction({
        subject: 'Ticket B only',
        priority: 'medium',
        message: 'Body B'
      })
    )
    expectData(ticketB)

    const listA = await asUser(a.owner, () =>
      getMySupportTicketsAction({ page: 1, limit: 50 })
    )
    expectData(listA)
    expect(listA.data[0].some(t => t.id === ticketA.data.id)).toBe(true)
    expect(listA.data[0].some(t => t.id === ticketB.data.id)).toBe(false)

    // IDOR: cannot read another user's ticket details
    expectServerError(
      await asUser(a.owner, () =>
        getSupportTicketDetailsAction(ticketB.data.id)
      ),
      'access'
    )

    expectServerError(
      await asUser(a.owner, () =>
        addSupportTicketMessageAction({
          ticketId: ticketB.data.id,
          message: 'Injected'
        })
      ),
      'access'
    )
  })

  test('customer cannot message resolved ticket; cannot update status', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const admin = await fx.platformUser('admin')

    const ticket = await asUser(ws.staff, () =>
      createSupportTicketAction({
        subject: 'Billing question',
        priority: 'medium',
        message: 'Need invoice copy'
      })
    )
    expectData(ticket)

    // Only platform admin can change status
    expectServerError(
      await asUser(ws.owner, () =>
        updateSupportTicketStatusAction({
          ticketId: ticket.data.id,
          status: 'resolved'
        })
      ),
      'Forbidden'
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
      await asUser(ws.staff, () =>
        addSupportTicketMessageAction({
          ticketId: ticket.data.id,
          message: 'More info after resolve'
        })
      ),
      'Resolved or closed'
    )
  })

  test('anonymous cannot create or list tickets', async () => {
    expectServerError(
      await asAnonymous(() =>
        createSupportTicketAction({
          subject: 'Nope',
          priority: 'low',
          message: 'Should fail'
        })
      ),
      'Unauthorized'
    )
    expectServerError(
      await asAnonymous(() =>
        getMySupportTicketsAction({ page: 1, limit: 10 })
      ),
      'Unauthorized'
    )
  })

  test('regular user cannot list admin support tickets', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await asUser(ws.owner, () =>
      createSupportTicketAction({
        subject: 'Visible to admin',
        priority: 'urgent',
        message: 'Help'
      })
    )

    expectServerError(
      await asUser(ws.owner, () =>
        getAdminSupportTicketsAction({ page: 1, limit: 20 })
      ),
      'Forbidden'
    )
  })

  test('customer reply after admin response moves ticket back to in_progress', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const admin = await fx.platformUser('admin')

    const ticket = await asUser(ws.owner, () =>
      createSupportTicketAction({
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
      getSupportTicketDetailsAction(ticket.data.id)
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
      getSupportTicketDetailsAction(ticket.data.id)
    )
    expectData(after)
    expect(after.data.ticket.status).toBe('in_progress')
  })
})
