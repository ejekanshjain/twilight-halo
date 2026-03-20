/**
 * @fileoverview Contact Us Page
 *
 * Public form for users to submit inquiries and feedback.
 * Displays company contact information and a form that sends messages via server action.
 *
 * **Features:**
 * - Contact information display (address, email, phone)
 * - Form validation using Zod schema
 * - Async form submission via safe action
 * - Toast notifications for success/error
 * - Loading and disabled states during submission
 *
 * @module app/(marketing)/contact-us/page
 */

'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, Mail, MapPin, Phone } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '~/components/ui/button'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage
} from '~/components/ui/form'
import { Input } from '~/components/ui/input'
import { Textarea } from '~/components/ui/textarea'
import { useSafeActionMutation } from '~/lib/safe-action-client'
import { siteConfig } from '~/lib/siteConfig'
import { contactFormSchema, submitContactForm } from './actions'

/**
 * Type for contact form input values
 */
type ContactFormValues = z.infer<typeof contactFormSchema>

/**
 * Contact Us Page Component
 *
 * Displays contact information and a form for visitors to send inquiries.
 * Uses React Hook Form for validation and mutation hook for submission.
 *
 * @returns {JSX.Element} Contact page with form and company information
 */
export default function ContactUsPage() {
  const form = useForm<ContactFormValues>({
    resolver: zodResolver(contactFormSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      subject: '',
      message: ''
    }
  })

  const { mutate: execute, isPending } = useSafeActionMutation(
    submitContactForm,
    {
      onSuccess: data => {
        if (data) {
          toast.success(
            'Your message has been sent successfully. We will get back to you soon!'
          )
          form.reset()
        } else {
          toast.error('Something went wrong. Please try again.')
        }
      },
      onError: () => {
        toast.error('Something went wrong. Please try again.')
      }
    }
  )

  function onSubmit(data: ContactFormValues) {
    execute(data)
  }

  return (
    <div className="container mx-auto max-w-5xl px-4 py-12 md:px-0 md:py-24">
      <div className="mb-12 text-center">
        <h1 className="mb-4 text-4xl font-extrabold tracking-tight lg:text-5xl">
          Contact Us
        </h1>
        <p className="text-muted-foreground mx-auto max-w-2xl text-lg">
          Have questions, feedback, or need support? We're here to help. Reach
          out to us and our team will get back to you as soon as possible.
        </p>
      </div>

      <div className="grid gap-12 md:grid-cols-2">
        {/* Contact Information */}
        <div>
          <h2 className="mb-6 text-2xl font-semibold tracking-tight">
            Get in Touch
          </h2>
          <div className="space-y-6">
            <div className="flex items-start gap-4">
              <div className="bg-primary/10 text-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-lg">
                <MapPin className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-medium">Our Location</h3>
                <p className="text-muted-foreground mt-1 text-sm">
                  {siteConfig.contact.address}
                  <br />
                  {siteConfig.contact.location}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <div className="bg-primary/10 text-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-lg">
                <Mail className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-medium">Email Us</h3>
                <p className="text-muted-foreground mt-1 text-sm">
                  {siteConfig.contact.email}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <div className="bg-primary/10 text-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-lg">
                <Phone className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-medium">Call Us</h3>
                <p className="text-muted-foreground mt-1 text-sm">
                  {siteConfig.contact.phone}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Contact Form */}
        <div className="bg-card text-card-foreground rounded-xl border p-6 shadow-sm sm:p-8">
          <h2 className="mb-6 text-2xl font-semibold tracking-tight">
            Send a Message
          </h2>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <Input placeholder="John Doe" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email</FormLabel>
                      <FormControl>
                        <Input
                          type="email"
                          placeholder="john@example.com"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Phone (Optional)</FormLabel>
                      <FormControl>
                        <Input placeholder="+1 (555) 000-0000" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="subject"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Subject</FormLabel>
                    <FormControl>
                      <Input placeholder="How can we help?" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="message"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Message</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Tell us more about your inquiry..."
                        className="min-h-30 resize-y"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <Button type="submit" className="w-full" disabled={isPending}>
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Send Message
              </Button>
            </form>
          </Form>
        </div>
      </div>
    </div>
  )
}
