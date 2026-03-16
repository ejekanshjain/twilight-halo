/**
 * @fileoverview Email Testing Script for Eden & Sky E-commerce Platform
 *
 * This script tests the email functionality by sending a test email using
 * the configured SMTP transporter. It demonstrates the complete email flow:
 * - React Email component rendering
 * - HTML and plain text generation
 * - Email sending via nodemailer
 *
 * Useful for:
 * - Verifying SMTP configuration
 * - Testing email templates before deployment
 * - Debugging email delivery issues
 *
 * @requires EMAIL_SERVER_HOST - SMTP server hostname
 * @requires EMAIL_SERVER_PORT - SMTP server port
 * @requires EMAIL_SERVER_USER - SMTP authentication username
 * @requires EMAIL_SERVER_PASSWORD - SMTP authentication password
 * @requires EMAIL_FROM - Sender email address
 *
 * @example
 * ```bash
 * # Run the test email script
 * bun email:test
 * ```
 *
 * @warning Update the recipient email address before running in production.
 */

import { render, toPlainText } from '@react-email/render'
import TestEmail from '~/emails/test'
import { sendEmail } from '~/lib/nodemailer'

/**
 * Main function that tests email functionality by sending a test email.
 *
 * This function:
 * 1. Renders the React Email component to HTML with pretty formatting
 * 2. Converts the HTML to plain text for email clients that don't support HTML
 * 3. Sends the email using the configured nodemailer transporter
 * 4. Logs the result and exits the process
 *
 * @async
 * @returns {Promise<void>} Exits with code 0 on success
 *
 * @throws {Error} If email rendering fails
 * @throws {Error} If SMTP configuration is invalid
 * @throws {Error} If email sending fails
 */
async function main() {
  // Render the React Email component to HTML with pretty formatting
  const html = await render(
    TestEmail({
      name: 'Ekansh Jain'
    }),
    {
      pretty: true // Format HTML for better readability in source
    }
  )

  // Convert HTML to plain text for email clients that don't support HTML
  const text = toPlainText(html)

  // Send the test email via nodemailer
  const result = await sendEmail({
    to: 'ejekanshjain@gmail.com',
    subject: 'Test Email',
    text,
    html
  })

  console.info('Test email sent successfully', result)
}

// Execute the main function and exit the process when complete
if (import.meta.main) main().then(() => process.exit())
