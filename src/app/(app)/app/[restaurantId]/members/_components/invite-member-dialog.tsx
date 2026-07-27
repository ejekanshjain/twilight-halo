'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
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
import { ROLE_DESCRIPTIONS } from '~/lib/rbac'
import { inviteMemberAction } from '../../../../actions/members'
import {
  inviteMemberSchema,
  type InviteMemberForm
} from '../../../../actions/members.validation'

interface InviteMemberDialogProps {
  restaurantId: string
  children: React.ReactNode
}

export function InviteMemberDialog({
  restaurantId,
  children
}: InviteMemberDialogProps) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
    control
  } = useForm<InviteMemberForm>({
    resolver: zodResolver(inviteMemberSchema) as any,
    defaultValues: {
      restaurantId,
      email: '',
      role: 'staff'
    }
  })

  useEffect(() => {
    if (open) {
      reset({ restaurantId, email: '', role: 'staff' })
    }
  }, [open, restaurantId, reset])

  async function onSubmit(values: InviteMemberForm) {
    const result = await inviteMemberAction(values)

    if (result?.validationErrors) {
      toast.error('Please check your input.')
      return
    }

    if (result?.serverError) {
      toast.error(result.serverError)
      return
    }

    toast.success(`Invitation sent to ${values.email}`)
    setOpen(false)
    queryClient.invalidateQueries({
      queryKey: [`invitations-${restaurantId}`]
    })
    queryClient.invalidateQueries({
      queryKey: [`members-${restaurantId}`]
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-125">
        <DialogHeader>
          <DialogTitle>Invite a Teammate</DialogTitle>
          <DialogDescription>
            Send an email invitation to join this restaurant. They'll need to
            sign in (or create an account) using this email to accept.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 py-4">
          <Field orientation="vertical">
            <FieldContent>
              <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                Email Address
              </FieldTitle>
              <Input
                type="email"
                placeholder="teammate@example.com"
                autoComplete="off"
                {...register('email')}
                aria-invalid={!!errors.email}
              />
              <FieldError
                errors={[errors.email]}
                className="mt-1.5 text-[13px]"
              />
            </FieldContent>
          </Field>

          <Field orientation="vertical">
            <FieldContent>
              <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                Role
              </FieldTitle>
              <Controller
                control={control}
                name="role"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select role" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="admin">
                        {ROLE_DESCRIPTIONS.admin}
                      </SelectItem>
                      <SelectItem value="staff">
                        {ROLE_DESCRIPTIONS.staff}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
              <FieldError
                errors={[errors.role]}
                className="mt-1.5 text-[13px]"
              />
            </FieldContent>
          </Field>

          <DialogFooter>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:w-auto"
            >
              {isSubmitting ? 'Sending invitation…' : 'Send invitation'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
