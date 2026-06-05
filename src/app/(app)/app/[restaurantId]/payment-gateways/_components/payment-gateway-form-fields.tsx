'use client'

import type {
  FieldErrors,
  UseFormRegister,
  UseFormSetValue
} from 'react-hook-form'
import {
  Field,
  FieldContent,
  FieldError,
  FieldTitle
} from '~/components/ui/field'
import { Input } from '~/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '~/components/ui/select'
import {
  PAYMENT_GATEWAY_INTEGRATIONS,
  type PaymentGatewayIntegration
} from '~/lib/payment-gateway-validation'

const INTEGRATIONS: { label: string; value: PaymentGatewayIntegration }[] =
  PAYMENT_GATEWAY_INTEGRATIONS.map(v => ({ label: v, value: v }))

interface PaymentGatewayFormFieldsProps {
  register: UseFormRegister<any>
  errors: FieldErrors<any>
  setValue: UseFormSetValue<any>
  integration: PaymentGatewayIntegration | undefined
  isEditing: boolean
}

export function PaymentGatewayFormFields({
  register,
  errors,
  setValue,
  integration,
  isEditing
}: PaymentGatewayFormFieldsProps) {
  return (
    <>
      <Field orientation="vertical">
        <FieldContent>
          <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
            Gateway Name
          </FieldTitle>
          <Input
            placeholder="e.g. Razorpay (Primary)"
            {...register('name')}
            aria-invalid={!!errors.name}
          />
          <FieldError errors={[errors.name]} className="mt-1.5 text-[13px]" />
        </FieldContent>
      </Field>

      <Field orientation="vertical">
        <FieldContent>
          <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
            Integration
          </FieldTitle>
          <Select
            value={integration as any}
            onValueChange={(val: any) => setValue('integration', val)}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select integration" />
            </SelectTrigger>
            <SelectContent>
              {INTEGRATIONS.map(opt => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError
            errors={[errors.integration]}
            className="mt-1.5 text-[13px]"
          />
        </FieldContent>
      </Field>

      <Field orientation="vertical">
        <FieldContent>
          <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
            Key / Client ID
          </FieldTitle>
          <Input
            placeholder="Your gateway key (public)"
            {...register('configId')}
            aria-invalid={!!errors.configId}
          />
          <FieldError
            errors={[errors.configId]}
            className="mt-1.5 text-[13px]"
          />
        </FieldContent>
      </Field>

      <Field orientation="vertical">
        <FieldContent>
          <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
            Secret
          </FieldTitle>
          <Input
            type="password"
            placeholder={
              isEditing ? 'Leave blank to keep existing secret' : 'Required'
            }
            {...register('configSecret')}
            aria-invalid={!!errors.configSecret}
          />
          <FieldError
            errors={[errors.configSecret]}
            className="mt-1.5 text-[13px]"
          />
        </FieldContent>
      </Field>

      <Field orientation="vertical">
        <FieldContent>
          <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
            Webhook Secret
          </FieldTitle>
          <Input
            type="password"
            placeholder={
              isEditing
                ? 'Leave blank to keep existing webhook secret'
                : 'Required'
            }
            {...register('configWebhookSecret')}
            aria-invalid={!!errors.configWebhookSecret}
          />
          <FieldError
            errors={[errors.configWebhookSecret]}
            className="mt-1.5 text-[13px]"
          />
        </FieldContent>
      </Field>
    </>
  )
}
