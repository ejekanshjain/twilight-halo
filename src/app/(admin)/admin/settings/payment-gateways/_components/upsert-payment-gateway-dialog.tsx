'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { PaymentGatewayFormFields } from '~/components/payment-gateway-form-fields'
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
  type UpsertAdminPaymentGatewayForm,
  upsertAdminPaymentGatewaySchema
} from '~/lib/payment-gateway-validation'
import { upsertAdminPaymentGatewayAction } from '../../../../actions/payment-gateways'

interface UpsertPaymentGatewayDialogProps {
  gateway?: {
    id: string
    name: string
    integration: 'Razorpay' | 'Stripe'
    configId?: string | null
  }
  children: React.ReactNode
}

export function UpsertPaymentGatewayDialog({
  gateway,
  children
}: UpsertPaymentGatewayDialogProps) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)

  const defaultValues = useMemo<UpsertAdminPaymentGatewayForm>(
    () => ({
      id: gateway?.id,
      name: gateway?.name ?? '',
      integration: (gateway?.integration ?? 'Stripe') as any,
      configId: gateway?.configId ?? '',
      configSecret: '',
      configWebhookSecret: ''
    }),
    [gateway]
  )

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
    setValue,
    control
  } = useForm<UpsertAdminPaymentGatewayForm>({
    resolver: zodResolver(upsertAdminPaymentGatewaySchema) as any,
    defaultValues
  })

  const integration = useWatch({ control, name: 'integration' })

  useEffect(() => {
    if (open) reset(defaultValues)
  }, [open, reset, defaultValues])

  async function onSubmit(values: UpsertAdminPaymentGatewayForm) {
    try {
      const result = await upsertAdminPaymentGatewayAction(values)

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
      queryClient.invalidateQueries({ queryKey: ['admin-payment-gateways'] })
    } catch {
      toast.error('An unexpected error occurred.')
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-130">
        <DialogHeader>
          <DialogTitle>
            {gateway ? 'Edit Payment Gateway' : 'Add Payment Gateway'}
          </DialogTitle>
          <DialogDescription>
            Create and manage global payment gateways available in the system.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <PaymentGatewayFormFields
            register={register}
            errors={errors}
            setValue={setValue}
            integration={integration}
            isEditing={!!gateway}
          />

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
