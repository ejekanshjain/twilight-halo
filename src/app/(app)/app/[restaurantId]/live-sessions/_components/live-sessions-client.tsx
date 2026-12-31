'use client'

import { useQueryClient } from '@tanstack/react-query'
import { formatDistanceToNow } from 'date-fns'
import { Armchair, ArrowRight, Clock, Loader2, Play, Users } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  getLiveSessionsOverviewAction,
  startTableSessionAction
} from '~/app/(app)/actions/live-sessions'
import {
  focusArrowItem,
  KeyEcho,
  useArrowKeys,
  useShortcut
} from '~/components/keyboard'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { Card } from '~/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '~/components/ui/dialog'
import { TABLE_NUMBER_TIMEOUT_MS } from '~/lib/constants'
import {
  useSafeActionMutation,
  useSafeActionQuery
} from '~/lib/safe-action-client'
import { findTableByNumber, shortcutKey } from '~/lib/shortcuts'
import { toastActionError, toastSuccessMessage } from '~/lib/toast-message'
import { useRestaurantContext } from '../../../_components/restaurant-context'

type TableCard = {
  id: string
  name: string
  capacity: number | null
  isActive: boolean
  activeSession: {
    id: string
    startedAt: Date | string
    activeOrderCount: number
  } | null
}

const DIGITS = [...'0123456789']

export function LiveSessionsClient() {
  const { id: restaurantId } = useRestaurantContext()
  const router = useRouter()
  const queryClient = useQueryClient()
  const [selectedTable, setSelectedTable] = useState<TableCard | null>(null)

  const floorRef = useRef<HTMLDivElement>(null)
  const startButtonRef = useRef<HTMLButtonElement>(null)
  const [typed, setTyped] = useState<{ digits: string; echo: string } | null>(
    null
  )

  // Digits typed close together form one number.
  useEffect(() => {
    if (!typed) return
    const timer = setTimeout(() => setTyped(null), TABLE_NUMBER_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [typed])

  const queryKey = `live-sessions-${restaurantId}`
  const { data, isLoading } = useSafeActionQuery(
    queryKey,
    getLiveSessionsOverviewAction,
    { restaurantId },
    {
      staleTime: 0,
      refetchInterval: 10_000
    }
  )

  // Count up through table numbers: 2 comes before 10.
  const tables = useMemo(
    () =>
      data?.toSorted((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true })
      ) ?? [],
    [data]
  )

  const { mutate: startSession, isPending } = useSafeActionMutation(
    startTableSessionAction,
    {
      onSuccess: session => {
        if (!session) return
        toastSuccessMessage('Table session started')
        queryClient.invalidateQueries({ queryKey: [queryKey] })
        router.push(`/app/${restaurantId}/live-sessions/${session.id}`)
      },
      onError: err => toastActionError(err, 'Failed to start session')
    }
  )

  useArrowKeys(floorRef)
  useShortcut(DIGITS, event => {
    const key = shortcutKey(event)
    const digits = typed ? typed.digits + key : key
    const cards = Array.from(
      floorRef.current?.querySelectorAll<HTMLButtonElement>(
        '[data-arrow-item]:not(:disabled)'
      ) ?? []
    )
    const selected = cards.findIndex(card => card === document.activeElement)
    const match = findTableByNumber(
      cards.map(card => card.dataset.tableName ?? ''),
      digits,
      typed ? -1 : selected
    )
    const inactive = tables.filter(table => !table.isActive)
    const closed =
      inactive[
        findTableByNumber(
          inactive.map(table => table.name),
          digits
        )
      ]
    const echo =
      match !== -1
        ? `Table number ${digits}`
        : closed
          ? `${closed.name} is inactive`
          : `No table ${digits}`
    setTyped({ digits, echo })
    // Leave nothing selected, or Enter would open the table from before.
    if (match === -1) cards[selected]?.blur()
    else focusArrowItem(cards[match])
  })

  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <div
            key={index}
            className="bg-muted h-36 animate-pulse rounded-xl border"
          />
        ))}
      </div>
    )
  }

  return (
    <>
      <KeyEcho text={typed?.echo ?? null} />
      <div ref={floorRef} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tables.map(table => {
          const active = !!table.activeSession
          const disabled = !table.isActive

          return (
            <button
              key={table.id}
              type="button"
              data-arrow-item
              data-table-name={table.name}
              disabled={disabled}
              onClick={() => {
                if (table.activeSession) {
                  router.push(
                    `/app/${restaurantId}/live-sessions/${table.activeSession.id}`
                  )
                  return
                }
                setSelectedTable(table)
              }}
              className="focus-visible:ring-ring scroll-mt-20 scroll-mb-6 rounded-xl text-left outline-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Card
                className={`h-full gap-0 overflow-hidden p-0 transition-all hover:shadow-md ${
                  active
                    ? 'border-success/35 bg-success/5 ring-success/20 ring-1'
                    : 'hover:border-primary/40'
                }`}
              >
                <div className="flex items-start justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <div
                        className={`flex size-9 items-center justify-center rounded-lg ${
                          active
                            ? 'bg-success/15 text-success'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        <Armchair className="size-4" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="truncate text-base font-semibold">
                          {table.name}
                        </h2>
                        <p className="text-muted-foreground flex items-center gap-1 text-xs">
                          <Users className="size-3" />
                          {table.capacity ?? '-'} seats
                        </p>
                      </div>
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      active
                        ? 'border-success/25 bg-success/10 text-success'
                        : 'bg-muted text-muted-foreground'
                    }
                  >
                    {active ? 'Active' : 'Inactive'}
                  </Badge>
                </div>

                <div className="border-t px-4 py-3">
                  {table.activeSession ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-muted-foreground space-y-1 text-xs">
                        <p className="flex items-center gap-1">
                          <Clock className="size-3" />
                          Started{' '}
                          {formatDistanceToNow(
                            new Date(table.activeSession.startedAt),
                            { addSuffix: true }
                          )}
                        </p>
                        <p>
                          {table.activeSession.activeOrderCount} active order
                          {table.activeSession.activeOrderCount === 1
                            ? ''
                            : 's'}
                        </p>
                      </div>
                      <ArrowRight className="text-success size-4 shrink-0" />
                    </div>
                  ) : (
                    <div className="text-muted-foreground flex items-center justify-between text-xs">
                      <span>Tap to start service</span>
                      <Play className="size-3.5" />
                    </div>
                  )}
                </div>
              </Card>
            </button>
          )
        })}
      </div>

      <Dialog
        open={!!selectedTable}
        onOpenChange={open => {
          if (!open) setSelectedTable(null)
        }}
      >
        <DialogContent
          onOpenAutoFocus={event => {
            // Enter starts the session, instead of pressing Cancel.
            event.preventDefault()
            startButtonRef.current?.focus()
          }}
        >
          <DialogHeader>
            <DialogTitle>Start Table Session?</DialogTitle>
            <DialogDescription>
              This will open a live session for {selectedTable?.name}. New
              orders from this table will be grouped into that session.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedTable(null)}>
              Cancel
            </Button>
            <Button
              ref={startButtonRef}
              disabled={isPending || !selectedTable}
              onClick={() => {
                if (!selectedTable) return
                startSession({ restaurantId, tableId: selectedTable.id })
              }}
            >
              {isPending ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : (
                <Play className="mr-2 size-4" />
              )}
              Start Session
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
