/**
 * @fileoverview Server action for contact form submission.
 *
 * Validates and processes contact form data from the contact page.
 * Stores inquiries in the database for admin review.
 *
 * **Features:**
 * - Input validation with Zod schema
 * - Protected action (requires authentication)
 * - Database persistence
 * - Error handling and logging
 *
 * @module app/(marketing)/contact-us/actions
 */

'use server'

import { z } from 'zod'
import { db } from '~/db'
import { contactLeadsTable } from '~/db/schema'
import { actionClient } from '~/lib/safe-action'
import {
  emailValidation,
  phoneValidation,
  stringValidation
} from '~/lib/validations'

/**
 * Contact form input schema
 * Validates email, name, phone, subject, and message fields
 */
export const contactFormSchema = z.object({
  name: stringValidation,
  email: emailValidation,
  phone: phoneValidation.optional(),
  subject: stringValidation,
  message: z
    .string()
    .min(10, { message: 'Message must be at least 10 characters' })
    .max(5000)
})

/**
 * Submit contact form action
 *
 * Validates form input and stores the contact inquiry in the database.
 * Returns true on success, null on error.
 *
 * @param {Object} input - Form data from contact page
 * @param {string} input.name - Visitor name
 * @param {string} input.email - Visitor email
 * @param {string} [input.phone] - Visitor phone (optional)
 * @param {string} input.subject - Inquiry subject
 * @param {string} input.message - Inquiry message
 * @returns {Promise<boolean|null>} True on successful insert, null on error
 */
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
