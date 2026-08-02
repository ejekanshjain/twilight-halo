'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { motion } from 'framer-motion'
import {
  Loader2,
  Mail,
  MessageSquare,
  Phone,
  Send,
  Tag,
  User
} from 'lucide-react'
import Image from 'next/image'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { SectionHeader } from '~/components/section-header'
import { Button } from '~/components/ui/button'
import { Field, FieldError } from '~/components/ui/field'
import { Input } from '~/components/ui/input'
import { Textarea } from '~/components/ui/textarea'
import { useSafeActionMutation } from '~/lib/safe-action-client'
import { siteConfig } from '~/lib/siteConfig'
import { toastErrorMessage, toastSuccessMessage } from '~/lib/toast-message'
import { submitContactForm } from './actions'
import { contactFormSchema } from './validation'

type ContactFormValues = z.infer<typeof contactFormSchema>

export function ContactForm() {
  const { contact } = siteConfig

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
      {/* Left Side: Ultra-Compact Form Card */}
      <motion.div
        initial={{ opacity: 0, x: -30 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.8 }}
        className="relative flex justify-center lg:justify-start"
      >
        {/* Decorative Arrow Flipped */}
        <div className="absolute top-[-20px] right-[-100px] -z-10 hidden lg:block">
          <svg
            width="300"
            height="150"
            viewBox="0 0 300 150"
            fill="none"
            className="text-[#FF5A26]/15"
          >
            <path
              d="M290 140C240 140 160 100 100 50C40 0 10 10 5 40"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray="6 6"
              strokeLinecap="round"
            />
            <path
              d="M15 30L5 42L18 48"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div className="z-10 w-full max-w-[460px] rounded-[2.5rem] border border-zinc-100 bg-white/95 p-6 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.1)] backdrop-blur-md sm:p-8 dark:border-zinc-700/50 dark:bg-zinc-900/90">
          <SectionHeader
            title={[
              { text: "Let's", type: 'default' },
              { text: 'Talk!', type: 'highlight' }
            ]}
            description={contact.description}
            alignment="left"
            accentColor="orange"
            className="mb-6"
            titleClassName="text-[26px] md:text-[32px]"
          />

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3.5">
            <Controller
              control={form.control}
              name="name"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid} className="space-y-1">
                  <label className="text-[10px] font-bold tracking-widest text-[#0A0A0A] uppercase dark:text-white">
                    {contact.form.nameLabel}
                  </label>
                  <div className="group relative">
                    <User className="absolute top-1/2 left-4 h-3.5 w-3.5 -translate-y-1/2 text-[#D1D5DB] transition-colors group-focus-within:text-[#FF5A26] dark:text-zinc-500" />
                    <Input
                      id={field.name}
                      placeholder="John Doe"
                      className="h-10 rounded-xl border-zinc-100 bg-[#FAFAFA] pl-10 text-[13px] font-medium transition-all focus:border-[#FF5A26] focus:bg-white focus:ring-0 dark:border-zinc-700/50 dark:bg-zinc-800/80 dark:text-white dark:placeholder:text-zinc-400"
                      {...field}
                    />
                  </div>
                  <FieldError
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
                    <label className="text-[10px] font-bold tracking-widest text-[#0A0A0A] uppercase dark:text-white">
                      {contact.form.emailLabel}
                    </label>
                    <div className="group relative">
                      <Mail className="absolute top-1/2 left-4 h-3.5 w-3.5 -translate-y-1/2 text-[#D1D5DB] transition-colors group-focus-within:text-[#FF5A26] dark:text-zinc-500" />
                      <Input
                        id={field.name}
                        type="email"
                        placeholder="john@example.com"
                        className="h-10 rounded-xl border-zinc-100 bg-[#FAFAFA] pl-10 text-[13px] font-medium transition-all focus:border-[#FF5A26] focus:bg-white focus:ring-0 dark:border-zinc-700/50 dark:bg-zinc-800/80 dark:text-white dark:placeholder:text-zinc-400"
                        {...field}
                      />
                    </div>
                    <FieldError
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
                      <label className="text-[10px] font-bold tracking-widest text-[#0A0A0A] uppercase dark:text-white">
                        {contact.form.phoneLabel}
                      </label>
                      <span className="text-[9px] font-bold text-[#A1A1AA] uppercase">
                        {contact.form.phoneOptional}
                      </span>
                    </div>
                    <div className="group relative">
                      <Phone className="absolute top-1/2 left-4 h-3.5 w-3.5 -translate-y-1/2 text-[#D1D5DB] transition-colors group-focus-within:text-[#FF5A26] dark:text-zinc-500" />
                      <Input
                        id={field.name}
                        placeholder="+1 (555) 000-0000"
                        className="h-10 rounded-xl border-zinc-100 bg-[#FAFAFA] pl-10 text-[13px] font-medium transition-all focus:border-[#FF5A26] focus:bg-white focus:ring-0 dark:border-zinc-700/50 dark:bg-zinc-800/80 dark:text-white dark:placeholder:text-zinc-400"
                        {...field}
                      />
                    </div>
                    <FieldError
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
                  <label className="text-[10px] font-bold tracking-widest text-[#0A0A0A] uppercase dark:text-white">
                    {contact.form.subjectLabel}
                  </label>
                  <div className="group relative">
                    <Tag className="absolute top-1/2 left-4 h-3.5 w-3.5 -translate-y-1/2 text-[#D1D5DB] transition-colors group-focus-within:text-[#FF5A26] dark:text-zinc-500" />
                    <Input
                      id={field.name}
                      placeholder={contact.form.subjectPlaceholder}
                      className="h-10 rounded-xl border-zinc-100 bg-[#FAFAFA] pl-10 text-[13px] font-medium transition-all focus:border-[#FF5A26] focus:bg-white focus:ring-0 dark:border-zinc-700/50 dark:bg-zinc-800/80 dark:text-white dark:placeholder:text-zinc-400"
                      {...field}
                    />
                  </div>
                  <FieldError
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
                  <label className="text-[10px] font-bold tracking-widest text-[#0A0A0A] uppercase dark:text-white">
                    {contact.form.messageLabel}
                  </label>
                  <div className="group relative">
                    <MessageSquare className="absolute top-4 left-4 h-3.5 w-3.5 text-[#D1D5DB] transition-colors group-focus-within:text-[#FF5A26] dark:text-zinc-500" />
                    <Textarea
                      id={field.name}
                      placeholder={contact.form.messagePlaceholder}
                      className="min-h-[70px] rounded-xl border-zinc-100 bg-[#FAFAFA] pt-3 pl-10 text-[13px] font-medium transition-all focus:border-[#FF5A26] focus:bg-white focus:ring-0 dark:border-zinc-700/50 dark:bg-zinc-800/80 dark:text-white dark:placeholder:text-zinc-400"
                      {...field}
                    />
                  </div>
                  <FieldError
                    errors={fieldState.error ? [fieldState.error] : undefined}
                  />
                </Field>
              )}
            />

            <div className="space-y-3 pt-2">
              <Button
                type="submit"
                className="group h-12 w-full rounded-xl bg-[#FF5A26] text-[15px] font-bold text-white shadow-lg shadow-[#FF5A26]/20 transition-all hover:-translate-y-1 hover:bg-[#FF5A26]/90 disabled:opacity-70"
                disabled={isPending}
              >
                {isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <span className="flex items-center gap-2">
                    {contact.form.submitLabel}
                    <Send className="h-4 w-4 transition-transform group-hover:translate-x-1 group-hover:-translate-y-1" />
                  </span>
                )}
              </Button>
              <p className="text-center text-[10px] font-bold tracking-tight text-[#71717A] dark:text-[#A1A1AA]">
                {contact.expectationMessage}
              </p>
            </div>
          </form>
        </div>
      </motion.div>

      {/* Right Side: High-Impact Illustration - Strengthened Masking */}
      <div className="relative flex flex-col justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.2 }}
          className="relative aspect-square w-full max-w-[min(1000px,85vh)]"
          style={{
            maskImage:
              'radial-gradient(circle at center, black 30%, transparent 75%)',
            WebkitMaskImage:
              'radial-gradient(circle at center, black 30%, transparent 75%)'
          }}
        >
          <Image
            src="/contact-2d-no-blue-light.png"
            alt={`${siteConfig.name} Contact Illustration`}
            fill
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="object-contain dark:hidden"
            priority
          />
          <Image
            src="/contact-2d-no-blue-dark.png"
            alt={`${siteConfig.name} Contact Illustration Dark`}
            fill
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="hidden object-contain dark:block"
            priority
          />
        </motion.div>
      </div>
    </div>
  )
}
