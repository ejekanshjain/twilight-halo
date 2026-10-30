'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import {
  Loader2,
  Mail,
  MessageSquare,
  Phone,
  Send,
  Tag,
  User
} from 'lucide-react'
import { motion } from 'motion/react'
import Image from 'next/image'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '~/components/ui/button'
import { Field, FieldError, FieldLabel } from '~/components/ui/field'
import { Input } from '~/components/ui/input'
import { Textarea } from '~/components/ui/textarea'
import { trackAnalyticsEvent } from '~/lib/analytics'
import { ANALYTICS_EVENTS } from '~/lib/constants'
import { useSafeActionMutation } from '~/lib/safe-action-client'
import { siteConfig } from '~/lib/siteConfig'
import { toastErrorMessage, toastSuccessMessage } from '~/lib/toast-message'
import { marketingDelay, marketingDuration, marketingReveal } from '../motion'
import { SectionHeader } from '../section-header'
import { submitContactForm } from './actions'
import { contactFormSchema } from './validation'

type ContactFormValues = z.infer<typeof contactFormSchema>

const fieldLabelClassName =
  'text-foreground text-[10px] font-bold tracking-widest uppercase'
const fieldControlClassName =
  'border-border bg-muted/50 h-10 rounded-xl pl-10 text-[13px] font-medium transition-[background-color,border-color] focus:border-primary focus:bg-background dark:border-border/50 dark:bg-muted/80'
const fieldIconClassName =
  'text-muted-foreground group-focus-within:text-primary absolute top-1/2 left-4 h-3.5 w-3.5 -translate-y-1/2 transition-colors'

export function ContactForm() {
  const { contact } = siteConfig
  const copy = siteConfig.marketing.contact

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
          trackAnalyticsEvent(ANALYTICS_EVENTS.generateLead)
          toastSuccessMessage(contact.successMessage)
          form.reset()
        } else {
          toastErrorMessage(contact.errorMessage)
        }
      },
      onError: () => {
        toastErrorMessage(contact.errorMessage)
      }
    }
  )

  function onSubmit(data: ContactFormValues) {
    execute(data)
  }

  return (
    <div className="grid w-full items-center gap-8 lg:grid-cols-2">
      <motion.div
        initial={{ opacity: 0, x: -30 }}
        animate={{ opacity: 1, x: 0 }}
        transition={marketingReveal()}
        className="flex justify-center lg:justify-start"
      >
        <div className="border-border bg-card/95 shadow-foreground/10 dark:border-border/50 dark:bg-card/90 w-full max-w-115 rounded-[2.5rem] border p-6 shadow-2xl backdrop-blur-md sm:p-8">
          <SectionHeader
            title={[
              { text: copy.title.lead },
              { text: copy.title.accent, type: 'highlight' }
            ]}
            description={contact.description}
            alignment="left"
            accentColor="orange"
            className="mb-6"
            titleClassName="text-[26px] md:text-[32px]"
            headingLevel={1}
          />

          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-3.5"
            aria-busy={isPending}
          >
            <Controller
              control={form.control}
              name="name"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="space-y-1">
                  <FieldLabel
                    htmlFor={field.name}
                    className={fieldLabelClassName}
                  >
                    {contact.form.nameLabel}
                  </FieldLabel>
                  <div className="group relative">
                    <User className={fieldIconClassName} aria-hidden="true" />
                    <Input
                      id={field.name}
                      autoComplete="name"
                      autoCapitalize="words"
                      placeholder={copy.placeholders.name}
                      aria-invalid={fieldState.invalid}
                      aria-describedby={
                        fieldState.error ? `${field.name}-error` : undefined
                      }
                      className={fieldControlClassName}
                      {...field}
                    />
                  </div>
                  <FieldError
                    id={`${field.name}-error`}
                    errors={fieldState.error ? [fieldState.error] : undefined}
                  />
                </Field>
              )}
            />

            <div className="grid gap-3.5 sm:grid-cols-2">
              <Controller
                control={form.control}
                name="email"
                render={({ field, fieldState }) => (
                  <Field
                    data-invalid={fieldState.invalid}
                    className="space-y-1"
                  >
                    <FieldLabel
                      htmlFor={field.name}
                      className={fieldLabelClassName}
                    >
                      {contact.form.emailLabel}
                    </FieldLabel>
                    <div className="group relative">
                      <Mail className={fieldIconClassName} aria-hidden="true" />
                      <Input
                        id={field.name}
                        type="email"
                        autoComplete="email"
                        autoCapitalize="off"
                        spellCheck={false}
                        placeholder={copy.placeholders.email}
                        aria-invalid={fieldState.invalid}
                        aria-describedby={
                          fieldState.error ? `${field.name}-error` : undefined
                        }
                        className={fieldControlClassName}
                        {...field}
                      />
                    </div>
                    <FieldError
                      id={`${field.name}-error`}
                      errors={fieldState.error ? [fieldState.error] : undefined}
                    />
                  </Field>
                )}
              />

              <Controller
                control={form.control}
                name="phone"
                render={({ field, fieldState }) => (
                  <Field
                    data-invalid={fieldState.invalid}
                    className="space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <FieldLabel
                        htmlFor={field.name}
                        className={fieldLabelClassName}
                      >
                        {contact.form.phoneLabel}
                      </FieldLabel>
                      <span className="text-muted-foreground text-[9px] font-bold uppercase">
                        {contact.form.phoneOptional}
                      </span>
                    </div>
                    <div className="group relative">
                      <Phone
                        className={fieldIconClassName}
                        aria-hidden="true"
                      />
                      <Input
                        id={field.name}
                        type="tel"
                        autoComplete="tel"
                        inputMode="tel"
                        placeholder={copy.placeholders.phone}
                        aria-invalid={fieldState.invalid}
                        aria-describedby={
                          fieldState.error ? `${field.name}-error` : undefined
                        }
                        className={fieldControlClassName}
                        {...field}
                      />
                    </div>
                    <FieldError
                      id={`${field.name}-error`}
                      errors={fieldState.error ? [fieldState.error] : undefined}
                    />
                  </Field>
                )}
              />
            </div>

            <Controller
              control={form.control}
              name="subject"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="space-y-1">
                  <FieldLabel
                    htmlFor={field.name}
                    className={fieldLabelClassName}
                  >
                    {contact.form.subjectLabel}
                  </FieldLabel>
                  <div className="group relative">
                    <Tag className={fieldIconClassName} aria-hidden="true" />
                    <Input
                      id={field.name}
                      autoComplete="off"
                      placeholder={contact.form.subjectPlaceholder}
                      aria-invalid={fieldState.invalid}
                      aria-describedby={
                        fieldState.error ? `${field.name}-error` : undefined
                      }
                      className={fieldControlClassName}
                      {...field}
                    />
                  </div>
                  <FieldError
                    id={`${field.name}-error`}
                    errors={fieldState.error ? [fieldState.error] : undefined}
                  />
                </Field>
              )}
            />

            <Controller
              control={form.control}
              name="message"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="space-y-1">
                  <FieldLabel
                    htmlFor={field.name}
                    className={fieldLabelClassName}
                  >
                    {contact.form.messageLabel}
                  </FieldLabel>
                  <div className="group relative">
                    <MessageSquare
                      className="text-muted-foreground group-focus-within:text-primary absolute top-4 left-4 h-3.5 w-3.5 transition-colors"
                      aria-hidden="true"
                    />
                    <Textarea
                      id={field.name}
                      autoComplete="off"
                      placeholder={contact.form.messagePlaceholder}
                      aria-invalid={fieldState.invalid}
                      aria-describedby={
                        fieldState.error ? `${field.name}-error` : undefined
                      }
                      className="border-border bg-muted/50 focus:border-primary focus:bg-background dark:border-border/50 dark:bg-muted/80 min-h-17.5 rounded-xl pt-3 pl-10 text-[13px] font-medium transition-[background-color,border-color]"
                      {...field}
                    />
                  </div>
                  <FieldError
                    id={`${field.name}-error`}
                    errors={fieldState.error ? [fieldState.error] : undefined}
                  />
                </Field>
              )}
            />

            <div className="space-y-3 pt-2">
              <Button
                type="submit"
                className="group bg-primary text-primary-foreground shadow-primary/20 hover:bg-primary/90 h-12 w-full rounded-xl text-[15px] font-bold shadow-lg transition-[background-color,box-shadow,translate] hover:-translate-y-1 disabled:opacity-70"
                disabled={isPending}
              >
                {isPending ? (
                  <>
                    <Loader2
                      className="mr-2 h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    {contact.form.submitPending}
                  </>
                ) : (
                  <span className="flex items-center gap-2">
                    {contact.form.submitLabel}
                    <Send
                      className="h-4 w-4 transition-transform group-hover:translate-x-1 group-hover:-translate-y-1"
                      aria-hidden="true"
                    />
                  </span>
                )}
              </Button>
              <p className="text-muted-foreground text-center text-[10px] font-bold tracking-tight">
                {contact.expectationMessage}
              </p>
            </div>
          </form>
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={marketingReveal(
          marketingDelay.stagger,
          marketingDuration.slow
        )}
        className="relative aspect-square w-full max-w-[min(1000px,85vh)]"
        style={{
          maskImage:
            'radial-gradient(circle at center, black 40%, transparent 90%)',
          WebkitMaskImage:
            'radial-gradient(circle at center, black 40%, transparent 90%)'
        }}
      >
        <Image
          src="/contact-2d-no-blue-light.png"
          alt={copy.illustrationAlt}
          fill
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="object-contain dark:hidden"
          priority
        />
        <Image
          src="/contact-2d-no-blue-dark.png"
          alt={copy.illustrationDarkAlt}
          fill
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="hidden object-contain dark:block"
          priority
        />
      </motion.div>
    </div>
  )
}
