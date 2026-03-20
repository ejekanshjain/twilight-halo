'use server'

import { z } from 'zod'
import { db } from '~/db'
import { contactLeadsTable } from '~/db/schema'
import { actionClient } from '~/lib/safe-action'

export const contactFormSchema = z.object({
  name: z.string().min(2, { message: 'Name is required' }),
  email: z.email({ message: 'Valid email is required' }),
  phone: z.string().optional(),
  subject: z.string().min(3, { message: 'Subject is required' }),
  message: z
    .string()
    .min(10, { message: 'Message must be at least 10 characters' })
})

export const submitContactForm = actionClient
  .inputSchema(contactFormSchema)
  .action(async ({ parsedInput }) => {
    try {
      await db.insert(contactLeadsTable).values({
        name: parsedInput.name,
        email: parsedInput.email,
        phone: parsedInput.phone || '',
        subject: parsedInput.subject,
        message: parsedInput.message
      })

      return true
    } catch (err) {
      console.error('Actions Error: submitContactForm', err)
      return null
    }
  })
