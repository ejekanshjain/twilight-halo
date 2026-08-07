'use client'

import { AlertTriangle, Loader2, ShieldAlert } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import {
  getTransferTargetsAction,
  transferOwnershipAction
} from '~/app/(app)/actions/members'
import { Avatar, AvatarFallback, AvatarImage } from '~/components/ui/avatar'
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
  FieldDescription,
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
import { OWNERSHIP_DEMOTION_NOTICE } from '~/lib/rbac'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import {
  toastErrorMessage,
  toastIfActionFailed,
  toastSuccessMessage
} from '~/lib/toast-message'

function getInitials(name: string, email: string) {
  const source = (name || email || '').trim()
  if (!source) return '?'
  const parts = source.split(/\s+/)
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return (parts[0]![0]! + parts[1]![0]!).toUpperCase()
}

export function TransferOwnershipDialog({
  restaurantId,
  restaurantName,
  children
}: {
  restaurantId: string
  restaurantName: string
  children: React.ReactNode
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [selectedUserId, setSelectedUserId] = useState<string>('')
  const [confirmation, setConfirmation] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const { data: candidates, isLoading } = useSafeActionQuery(
    `transfer-targets-${restaurantId}`,
    getTransferTargetsAction,
    { restaurantId },
    { enabled: open }
  )

  function handleOpenChange(next: boolean) {
    if (!next) {
      setSelectedUserId('')
      setConfirmation('')
    }
    setOpen(next)
  }

  const selectedCandidate = candidates?.find(c => c.userId === selectedUserId)
  const canSubmit =
    !!selectedUserId && confirmation === 'TRANSFER' && !submitting

  async function handleTransfer() {
    if (!canSubmit) return

    setSubmitting(true)
    try {
      const result = await transferOwnershipAction({
        restaurantId,
        newOwnerUserId: selectedUserId,
        confirmation: 'TRANSFER'
      })

      if (result?.validationErrors && !result.serverError) {
        toastErrorMessage('Please type TRANSFER to confirm.')
        return
      }
      if (toastIfActionFailed(result)) return

      toastSuccessMessage(
        `Ownership of ${restaurantName} transferred to ${selectedCandidate?.name || 'the new owner'}.`
      )
      setOpen(false)
      router.refresh()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-130">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert className="text-destructive size-5" />
            Transfer Ownership
          </DialogTitle>
          <DialogDescription>
            Transfer ownership of <strong>{restaurantName}</strong> to another
            member. {OWNERSHIP_DEMOTION_NOTICE}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="border-destructive/30 bg-destructive/5 flex gap-3 rounded-lg border p-3">
            <AlertTriangle className="text-destructive mt-0.5 size-4 shrink-0" />
            <p className="text-foreground text-xs leading-relaxed">
              This action takes effect immediately and cannot be undone. The new
              primary owner will gain full control over this restaurant.
            </p>
          </div>

          <Field orientation="vertical">
            <FieldContent>
              <FieldTitle className="mb-1.5 text-[13px] font-semibold">
                New owner
              </FieldTitle>
              <Select
                value={selectedUserId}
                onValueChange={setSelectedUserId}
                disabled={isLoading || (candidates?.length ?? 0) === 0}
              >
                <SelectTrigger className="h-12 w-full">
                  <SelectValue
                    placeholder={
                      isLoading
                        ? 'Loading members…'
                        : candidates && candidates.length === 0
                          ? 'Invite a member first'
                          : 'Choose a member'
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {candidates?.map(candidate => (
                    <SelectItem key={candidate.userId} value={candidate.userId}>
                      <div className="flex items-center gap-2">
                        <Avatar size="sm">
                          {candidate.image ? (
                            <AvatarImage
                              src={candidate.image}
                              alt={candidate.name}
                            />
                          ) : null}
                          <AvatarFallback>
                            {getInitials(candidate.name, candidate.email)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col">
                          <span className="text-sm font-medium">
                            {candidate.name}
                          </span>
                          <span className="text-muted-foreground text-xs">
                            {candidate.email} · {candidate.role}
                          </span>
                        </div>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription className="mt-1.5 text-[12px]">
                Only existing members are listed. Invite the user first if they
                aren&apos;t here.
              </FieldDescription>
            </FieldContent>
          </Field>

          <Field orientation="vertical">
            <FieldContent>
              <FieldTitle className="mb-1.5 text-[13px] font-semibold">
                Type TRANSFER to confirm
              </FieldTitle>
              <Input
                value={confirmation}
                onChange={e => setConfirmation(e.target.value)}
                placeholder="TRANSFER"
                autoComplete="off"
                spellCheck={false}
              />
            </FieldContent>
          </Field>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleTransfer}
            disabled={!canSubmit}
          >
            {submitting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : null}
            Transfer ownership
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
