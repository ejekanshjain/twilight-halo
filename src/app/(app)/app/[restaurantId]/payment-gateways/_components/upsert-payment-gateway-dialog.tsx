'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { PaymentGatewayFormFields } from '~/app/(app)/app/[restaurantId]/payment-gateways/_components/payment-gateway-form-fields'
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
  UpsertPaymentGatewayForm,
  upsertPaymentGatewaySchema
} from '~/lib/payment-gateway-validation'
import { upsertPaymentGatewayAction } from '../../../../actions/payment-gateways'

interface UpsertPaymentGatewayDialogProps {
  restaurantId: string
  gateway?: {
    id: string
    name: string
    integration: 'Razorpay'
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

  const defaultValues = useMemo<UpsertPaymentGatewayForm>(
    () => ({
      id: gateway?.id,
      restaurantId,
      name: gateway?.name ?? '',
      integration: (gateway?.integration ?? 'Razorpay') as any,
      configId: gateway?.configId ?? '',
      configSecret: '',
      configWebhookSecret: ''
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
          <DialogTitle>
            {gateway ? 'Edit Payment Gateway' : 'Add Payment Gateway'}
          </DialogTitle>
          <DialogDescription>
            Configure your restaurant payment gateway integration.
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
