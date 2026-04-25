'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '~/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '~/components/ui/dialog'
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
import { upsertPaymentGatewayAction } from '../../../../actions/payment-gateways'
import {
  upsertPaymentGatewaySchema,
  type UpsertPaymentGatewayForm
} from '../../../../actions/payment-gateways.validation'

type PaymentGatewayIntegration = 'Test' | 'Razorpay' | 'Stripe'

const INTEGRATIONS: { label: string; value: PaymentGatewayIntegration }[] = [
  { label: 'Stripe', value: 'Stripe' },
  { label: 'Razorpay', value: 'Razorpay' },
  { label: 'Test', value: 'Test' }
]

interface UpsertPaymentGatewayDialogProps {
  restaurantId: string
  gateway?: {
    id: string
    name: string
    integration: PaymentGatewayIntegration
    configId?: string | null
  }
  children: React.ReactNode
}

export function UpsertPaymentGatewayDialog({
  restaurantId,
  gateway,
  children
}: UpsertPaymentGatewayDialogProps) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)

  const title = gateway ? 'Edit Payment Gateway' : 'Add Payment Gateway'

  const defaultValues = useMemo<UpsertPaymentGatewayForm>(
    () => ({
      id: gateway?.id,
      restaurantId,
      name: gateway?.name ?? '',
      integration: (gateway?.integration ?? 'Stripe') as any,
      configId: gateway?.configId ?? '',
      configSecret: ''
    }),
    [gateway, restaurantId]
  )

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
    setValue,
    control
  } = useForm<UpsertPaymentGatewayForm>({
    resolver: zodResolver(upsertPaymentGatewaySchema) as any,
    defaultValues
  })

  const integration = useWatch({ control, name: 'integration' })

  useEffect(() => {
    if (open) reset(defaultValues)
  }, [open, reset, defaultValues])

  async function onSubmit(values: UpsertPaymentGatewayForm) {
    try {
      const result = await upsertPaymentGatewayAction(values)

      if (result?.validationErrors) {
        toast.error('Please check your input.')
        return
      }

      if (result?.serverError) {
        toast.error(result.serverError)
        return
      }

      toast.success(
        gateway ? 'Gateway updated successfully' : 'Gateway created'
      )
      setOpen(false)
      queryClient.invalidateQueries({
        queryKey: [`payment-gateways-${restaurantId}`]
      })
    } catch {
      toast.error('An unexpected error occurred.')
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-130">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Configure your restaurant payment gateway integration.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Field orientation="vertical">
            <FieldContent>
              <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                Gateway Name
              </FieldTitle>
              <Input
                placeholder="e.g. Stripe (Primary)"
                {...register('name')}
                aria-invalid={!!errors.name}
              />
              <FieldError
                errors={[errors.name]}
                className="mt-1.5 text-[13px]"
              />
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
                  gateway ? 'Leave blank to keep existing secret' : 'Required'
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

          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : 'Save Gateway'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
