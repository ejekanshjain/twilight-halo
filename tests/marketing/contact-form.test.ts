import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { submitContactForm } from '~/app/(marketing)/contact-us/actions'
import { db } from '~/db'
import { contactLeadsTable } from '~/db/schema'
import { asAnonymous, expectData } from '../helpers'

describe('marketing contact form', () => {
  const leadIds: string[] = []
  afterEach(async () => {
    if (leadIds.length) {
      for (const id of leadIds) {
        await db.delete(contactLeadsTable).where(eq(contactLeadsTable.id, id))
      }
      leadIds.length = 0
    }
  })

  test('anyone can submit a contact lead', async () => {
    const email = `contact-${Date.now()}@example.com`
    const result = await asAnonymous(() =>
      submitContactForm({
        name: 'Prospect Owner',
        email,
        phone: '9876543210',
        subject: 'Multi-location inquiry',
        message: 'We want pricing for 5 restaurants please.'
      })
    )
    expectData(result)
    expect(result.data).toBe(true)

    const rows = await db.query.contactLeadsTable.findMany({
      where: eq(contactLeadsTable.email, email)
    })
    expect(rows.length).toBe(1)
    expect(rows[0]!.subject).toBe('Multi-location inquiry')
    leadIds.push(rows[0]!.id)
  })

  test('accepts a message with the phone number left blank', async () => {
    const email = `contact-nophone-${Date.now()}@example.com`
    const result = await asAnonymous(() =>
      submitContactForm({
        name: 'Prospect Owner',
        email,
        phone: '',
        subject: 'Demo request',
        message: 'Please send pricing for a single cafe.'
      })
    )
    expectData(result)
    expect(result.data).toBe(true)

    const rows = await db.query.contactLeadsTable.findMany({
      where: eq(contactLeadsTable.email, email)
    })
    expect(rows.length).toBe(1)
    leadIds.push(rows[0]!.id)
  })

  test('rejects short messages via validation', async () => {
    const result = await asAnonymous(() =>
      submitContactForm({
        name: 'X',
        email: 'x@example.com',
        subject: 'Hi',
        message: 'short'
      })
    )
    expect(result?.validationErrors).toBeTruthy()
  })
})
