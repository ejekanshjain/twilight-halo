'use client'

import { useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Edit2,
  Loader2,
  MoreHorizontal,
  Plus,
  SlidersHorizontal,
  Trash2
} from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import {
  deleteAddOnGroupAction,
  getMenuItemAddOnGroupsAction
} from '~/app/(app)/actions/add-ons'
import { useRestaurantContext } from '~/app/(app)/app/_components/restaurant-context'
import { PageHeading } from '~/components/page-heading'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '~/components/ui/alert-dialog'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { Card } from '~/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '~/components/ui/dropdown-menu'
import { MAX_ADD_ON_GROUPS_PER_ITEM } from '~/lib/constants'
import { formatCurrency } from '~/lib/format-currency'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { toastIfActionFailed, toastSuccessMessage } from '~/lib/toast-message'
import {
  UpsertAddOnGroupDialog,
  type AddOnGroupRecord
} from './upsert-add-on-group-dialog'

/** Human-readable selection rule, e.g. "Pick exactly 1" or "Up to 3". */
function selectionRule(group: AddOnGroupRecord) {
  const min = group.minSelections
  const max = group.maxSelections
  if (max !== null && min === max) return `Pick exactly ${max}`
  if (max !== null && min > 0) return `Pick ${min} to ${max}`
  if (max !== null) return `Up to ${max}`
  if (min > 0) return `Pick at least ${min}`
  return 'Any number'
}

export function AddOnGroupsClient({
  restaurantId,
  menuItemId
}: {
  restaurantId: string
  menuItemId: string
}) {
  const { currencyCode } = useRestaurantContext()
  const queryClient = useQueryClient()
  const queryKey = `menu-item-add-ons-${menuItemId}`
  const [deleteTarget, setDeleteTarget] = useState<AddOnGroupRecord | null>(
    null
  )
  const [isDeleting, setIsDeleting] = useState(false)

  const { data, isLoading } = useSafeActionQuery(
    queryKey,
    getMenuItemAddOnGroupsAction,
    { restaurantId, menuItemId }
  )

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: [queryKey] })
    // Staff order dialogs cache the orderable menu, add-ons included.
    queryClient.invalidateQueries({
      queryKey: [`orderable-menu-items-${restaurantId}`]
    })
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setIsDeleting(true)
    try {
      const result = await deleteAddOnGroupAction({
        restaurantId,
        groupId: deleteTarget.id
      })
      if (toastIfActionFailed(result)) return
      toastSuccessMessage('Add-on group deleted')
      setDeleteTarget(null)
      refresh()
    } finally {
      setIsDeleting(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="text-muted-foreground size-6 animate-spin" />
      </div>
    )
  }

  if (!data) {
    return (
      <div className="py-24 text-center">
        <p className="text-muted-foreground">Menu item not found.</p>
        <Button variant="outline" size="sm" className="mt-4" asChild>
          <Link href={`/app/${restaurantId}/menu`}>
            <ArrowLeft className="mr-2 size-4" />
            Back to menu
          </Link>
        </Button>
      </div>
    )
  }

  const { item, groups } = data
  const atLimit = groups.length >= MAX_ADD_ON_GROUPS_PER_ITEM

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" className="-ml-2" asChild>
        <Link href={`/app/${restaurantId}/menu`}>
          <ArrowLeft className="mr-2 size-4" />
          Back to menu
        </Link>
      </Button>

      <PageHeading
        title={`Add-ons for ${item.name}`}
        description="Group the choices guests can make for this item, such as size, toppings, or spice level."
        icon={SlidersHorizontal}
      >
        <UpsertAddOnGroupDialog
          restaurantId={restaurantId}
          menuItemId={menuItemId}
          nextSortOrder={groups.length}
          onSaved={refresh}
        >
          <Button size="sm" disabled={atLimit}>
            <Plus className="mr-2 size-4" />
            Add group
          </Button>
        </UpsertAddOnGroupDialog>
      </PageHeading>

      {atLimit ? (
        <p className="text-muted-foreground text-sm">
          This item has the maximum of {MAX_ADD_ON_GROUPS_PER_ITEM} groups.
          Delete one to add another.
        </p>
      ) : null}

      {groups.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-20 text-center">
          <SlidersHorizontal className="text-muted-foreground/40 size-12" />
          <p className="mt-4 text-lg font-semibold">No add-ons yet</p>
          <p className="text-muted-foreground mt-1 max-w-md text-sm">
            Guests order this item as it is. Add a group to offer choices, for
            example a Size group with Regular and Large.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {groups.map(group => (
            <Card key={group.id} className="gap-0 p-0">
              <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-semibold">
                    {group.name}
                  </h2>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Badge variant="outline">
                      {group.isRequired ? 'Required' : 'Optional'}
                    </Badge>
                    <Badge variant="outline">{selectionRule(group)}</Badge>
                  </div>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="size-8">
                      <MoreHorizontal className="size-4" />
                      <span className="sr-only">Open actions</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <UpsertAddOnGroupDialog
                      restaurantId={restaurantId}
                      menuItemId={menuItemId}
                      group={group}
                      nextSortOrder={groups.length}
                      onSaved={refresh}
                    >
                      <DropdownMenuItem
                        onSelect={event => event.preventDefault()}
                      >
                        <Edit2 className="mr-2 size-4" />
                        Edit
                      </DropdownMenuItem>
                    </UpsertAddOnGroupDialog>
                    <DropdownMenuItem
                      className="text-destructive"
                      onClick={() => setDeleteTarget(group)}
                    >
                      <Trash2 className="mr-2 size-4" />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <ul className="divide-y border-t">
                {group.addOns.map(addOn => (
                  <li
                    key={addOn.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate">{addOn.name}</span>
                      {!addOn.isAvailable ? (
                        <Badge variant="secondary" className="shrink-0">
                          Unavailable
                        </Badge>
                      ) : null}
                    </span>
                    <span className="text-muted-foreground shrink-0 font-mono">
                      + {formatCurrency(currencyCode, addOn.price)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={open => {
          if (!open && !isDeleting) setDeleteTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Add-on Group</AlertDialogTitle>
            <AlertDialogDescription>
              This removes{' '}
              <span className="text-foreground font-medium">
                {deleteTarget?.name}
              </span>{' '}
              and its {deleteTarget?.addOns.length ?? 0} option
              {deleteTarget?.addOns.length === 1 ? '' : 's'} from the guest
              menu. Past orders keep the options they recorded. This cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={isDeleting}
              onClick={() => void handleConfirmDelete()}
            >
              {isDeleting ? 'Deleting…' : 'Delete group'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
