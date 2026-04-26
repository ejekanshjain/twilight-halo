'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '~/components/ui/select'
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

  useEffect(() => {
    if (open) setRole(currentRole)
  }, [open, currentRole])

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

      if (result?.serverError) {
        toast.error(result.serverError)
        return
      }

      toast.success(`Role updated for ${memberName}`)
      setOpen(false)
      queryClient.invalidateQueries({
        queryKey: [`members-${restaurantId}`]
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-110">
        <DialogHeader>
          <DialogTitle>Change role</DialogTitle>
          <DialogDescription>
            Update <strong>{memberName}</strong>'s role in this restaurant.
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
              <SelectItem value="admin">
                Admin - manage settings, billing, members
              </SelectItem>
              <SelectItem value="staff">
                Staff - manage menu, tables, orders
              </SelectItem>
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
            {isSubmitting ? 'Saving...' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
