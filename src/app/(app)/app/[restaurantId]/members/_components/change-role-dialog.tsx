'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '~/components/ui/select'
import { ROLE_DESCRIPTIONS } from '~/lib/rbac'
import { toastIfActionFailed, toastSuccessMessage } from '~/lib/toast-message'
import { changeMemberRoleAction } from '../../../../actions/members'

type AssignableRole = 'admin' | 'staff'

interface ChangeRoleDialogProps {
  restaurantId: string
  membershipId: string
  memberName: string
  currentRole: AssignableRole
  children: React.ReactNode
}

export function ChangeRoleDialog({
  restaurantId,
  membershipId,
  memberName,
  currentRole,
  children
}: ChangeRoleDialogProps) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [role, setRole] = useState<AssignableRole>(currentRole)
  const [isSubmitting, setIsSubmitting] = useState(false)

  function handleOpenChange(next: boolean) {
    if (next) setRole(currentRole)
    setOpen(next)
  }

  async function handleSubmit() {
    if (role === currentRole) {
      setOpen(false)
      return
    }

    setIsSubmitting(true)
    try {
      const result = await changeMemberRoleAction({
        restaurantId,
        membershipId,
        role
      })

      if (toastIfActionFailed(result)) return

      toastSuccessMessage(`Role updated for ${memberName}`)
      setOpen(false)
      queryClient.invalidateQueries({
        queryKey: [`members-${restaurantId}`]
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-110">
        <DialogHeader>
          <DialogTitle>Change Role</DialogTitle>
          <DialogDescription>
            Update <strong>{memberName}</strong>&apos;s role in this restaurant.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <Select
            value={role}
            onValueChange={v => setRole(v as AssignableRole)}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select role" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="admin">{ROLE_DESCRIPTIONS.admin}</SelectItem>
              <SelectItem value="staff">{ROLE_DESCRIPTIONS.staff}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
