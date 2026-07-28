import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { getContactLeads } from '~/app/(admin)/actions/contact-leads'
import { getFeedbacks } from '~/app/(admin)/actions/feedbacks'
import { createFeedbackAction } from '~/app/(app)/actions/feedbacks'
import {
  addSupportTicketMessageAction,
  createSupportTicketAction,
  getAdminSupportTicketsAction,
  getSupportTicketDetailsAction,
  updateSupportTicketStatusAction
} from '~/app/actions/support-tickets'
import { db } from '~/db'
import { contactLeadsTable } from '~/db/schema'
import { asUser, expectData, expectServerError, Fixtures } from '../helpers'

describe('admin support tickets, feedbacks, contact leads', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('admin can list all tickets and reply as admin', async () => {
    const admin = await fx.platformUser('admin')
    const ws = await fx.workspace({ plan: 'pro' })

    const ticket = await asUser(ws.owner, () =>
      createSupportTicketAction({
        restaurantId: ws.restaurant.id,
        subject: 'Admin visibility check',
        priority: 'urgent',
        message: 'Customer opening message'
      })
    )
    expectData(ticket)

    const list = await asUser(admin, () =>
      getAdminSupportTicketsAction({
        page: 1,
        limit: 50,
        search: 'Admin visibility'
      })
    )
    expectData(list)
    expect(list.data[0].some(t => t.id === ticket.data.id)).toBe(true)

    const details = await asUser(admin, () =>
      getSupportTicketDetailsAction({ ticketId: ticket.data.id })
    )
    expectData(details)
    expect(details.data.ticket.userId).toBe(ws.owner.id)

    const adminReply = await asUser(admin, () =>
      addSupportTicketMessageAction({
        ticketId: ticket.data.id,
        message: 'We are looking into this.'
      })
    )
    expectData<NonNullable<(typeof adminReply)['data']>>(adminReply)
    expect(adminReply.data.isAdmin).toBe(true)

    // Admin reply moves status to waiting_customer
    const after = await asUser(admin, () =>
      getSupportTicketDetailsAction({ ticketId: ticket.data.id })
    )
    expectData(after)
    expect(after.data.ticket.status).toBe('waiting_customer')
    expect(after.data.messages.some(m => m.isAdmin)).toBe(true)

    expectData(
      await asUser(admin, () =>
        updateSupportTicketStatusAction({
          ticketId: ticket.data.id,
          status: 'closed'
        })
      )
    )
  })

  test('admin can list restaurant feedbacks', async () => {
    const admin = await fx.platformUser('admin')
    const ws = await fx.workspace({ plan: 'pro' })

    const feedback = await asUser(ws.staff, () =>
      createFeedbackAction({
        restaurantId: ws.restaurant.id,
        rating: 5,
        comment: 'Love the live sessions board'
      })
    )
    expectData(feedback)

    const list = await asUser(admin, () =>
      getFeedbacks({
        page: 1,
        limit: 50,
        search: 'live sessions'
      })
    )
    expectData(list)
    expect(
      list.data[0].some(
        f =>
          f.comment === 'Love the live sessions board' &&
          f.restaurantId === ws.restaurant.id
      )
    ).toBe(true)
  })

  test('admin can list contact leads; regular user cannot', async () => {
    const admin = await fx.platformUser('admin')
    const ws = await fx.workspace({ plan: 'pro' })

    const [lead] = await db
      .insert(contactLeadsTable)
      .values({
        name: 'Prospect Cafe',
        email: `lead-${Date.now()}@example.com`,
        phone: '9876543210',
        subject: 'Enterprise pricing',
        message: 'Interested in multi-location plan'
      })
      .returning()
    expect(lead).toBeTruthy()

    try {
      const list = await asUser(admin, () =>
        getContactLeads({
          page: 1,
          limit: 50,
          search: 'Enterprise pricing'
        })
      )
      expectData(list)
      expect(list.data[0].some(l => l.id === lead!.id)).toBe(true)

      expectServerError(
        await asUser(ws.owner, () => getContactLeads({ page: 1, limit: 10 })),
        'Forbidden'
      )
    } finally {
      await db
        .delete(contactLeadsTable)
        .where(eq(contactLeadsTable.id, lead!.id))
    }
  })
})
