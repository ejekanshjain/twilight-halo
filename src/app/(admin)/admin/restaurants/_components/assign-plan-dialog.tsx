'use client'

import { useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import {
  assignRestaurantPlan,
  getAssignablePlans
} from '~/app/(admin)/actions/restaurants'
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
  FieldDescription,
  FieldGroup,
  FieldLabel
} from '~/components/ui/field'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '~/components/ui/select'
import {
  useSafeActionMutation,
  useSafeActionQuery
} from '~/lib/safe-action-client'
import { toastActionError, toastSuccessMessage } from '~/lib/toast-message'

const UNASSIGNED = '__unassigned__'

export function AssignPlanDialog({
  restaurantId,
  restaurantName,
  currentPlanId
}: {
  restaurantId: string
  restaurantName: string
  currentPlanId: string | null
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [planId, setPlanId] = useState(currentPlanId ?? UNASSIGNED)
  const plans = useSafeActionQuery(
    'admin-assignable-plans',
    getAssignablePlans,
    undefined,
    { staleTime: 5 * 60_000 }
  )
  const assignment = useSafeActionMutation(assignRestaurantPlan, {
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin-restaurants'] })
      toastSuccessMessage('Restaurant plan updated')
      setOpen(false)
    },
    onError: error => {
      toastActionError(error, 'Failed to update restaurant plan')
    }
  })

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (nextOpen) setPlanId(currentPlanId ?? UNASSIGNED)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="xs">
          {currentPlanId ? 'Change plan' : 'Assign plan'}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Assign Plan</DialogTitle>
          <DialogDescription>
            Set the feature and quota plan for {restaurantName}. Changes take
            effect immediately.
          </DialogDescription>
        </DialogHeader>

        <FieldGroup>
          <Field>
            <FieldLabel htmlFor={`plan-${restaurantId}`}>Plan</FieldLabel>
            <Select
              value={planId}
              onValueChange={setPlanId}
              disabled={plans.isLoading || assignment.isPending}
            >
              <SelectTrigger id={`plan-${restaurantId}`} className="w-full">
                <SelectValue placeholder="Select a plan" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={UNASSIGNED}>No plan assigned</SelectItem>
                  {(plans.data ?? []).map(plan => (
                    <SelectItem key={plan.id} value={plan.id}>
                      {plan.name} ({plan.code})
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <FieldDescription>
              Restaurants without a plan cannot use plan-gated features or
              create quota-limited resources.
            </FieldDescription>
          </Field>
        </FieldGroup>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={assignment.isPending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={assignment.isPending || plans.isLoading}
            onClick={() =>
              assignment.mutate({
                restaurantId,
                planId: planId === UNASSIGNED ? null : planId
              })
            }
          >
            {assignment.isPending ? (
              <Loader2 data-icon="inline-start" className="animate-spin" />
            ) : null}
            Save assignment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
