'use client'

import { Database, Loader2, Sparkles, Trash2 } from 'lucide-react'
import { useAction } from 'next-safe-action/hooks'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import {
  deleteDemoDataAction,
  generateDemoDataAction
} from '~/app/(app)/actions/demo-data'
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
import { DEMO_DAYS } from '~/lib/demo-data/content'
import { toastActionError, toastSuccessMessage } from '~/lib/toast-message'

/**
 * Owner-only controls for the sample dataset.
 *
 * Both actions are restaurant-scoped and reversible: generating adds another
 * configured days of sample trading, and deleting takes every generated row back out.
 */
export function DemoDataSection({ restaurantId }: { restaurantId: string }) {
  const router = useRouter()
  const [confirmOpen, setConfirmOpen] = useState(false)

  const { execute: generate, isExecuting: isGenerating } = useAction(
    generateDemoDataAction,
    {
      onSuccess: ({ data }) => {
        toastSuccessMessage(
          `Added ${data?.orders ?? 0} orders and ${data?.invoices ?? 0} invoices across the last ${DEMO_DAYS} days.`
        )
        router.refresh()
      },
      onError: ({ error }) => {
        toastActionError(error, 'Failed to generate sample data')
      }
    }
  )

  const { execute: remove, isExecuting: isDeleting } = useAction(
    deleteDemoDataAction,
    {
      onSuccess: ({ data }) => {
        toastSuccessMessage(
          `Removed ${data?.orders ?? 0} orders and ${data?.invoices ?? 0} invoices.`
        )
        setConfirmOpen(false)
        router.refresh()
      },
      onError: ({ error }) => {
        toastActionError(error, 'Failed to delete sample data')
        setConfirmOpen(false)
      }
    }
  )

  const busy = isGenerating || isDeleting

  return (
    <section className="border-border bg-card rounded-lg border shadow-sm">
      <div className="grid gap-6 p-5 lg:grid-cols-[260px_1fr] lg:p-6">
        <div className="flex gap-3">
          <div className="bg-primary/10 text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
            <Database className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Sample Data</h2>
            <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
              Fill the last {DEMO_DAYS} days with sample orders, invoices, and
              payments so you can try the dashboard and reports.
            </p>
          </div>
        </div>
        <div className="flex items-start">
          <div className="border-border w-full rounded-lg border p-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium">Generate sample data</p>
                <p className="text-muted-foreground mt-1 text-sm">
                  Uses your own tables, menu items, and add-ons. Generate again
                  to add another {DEMO_DAYS} days on top.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                disabled={busy}
                onClick={() => generate({ restaurantId })}
              >
                {isGenerating ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                )}
                Generate
              </Button>
            </div>

            <div className="border-border mt-4 flex items-start justify-between gap-4 border-t pt-4">
              <div>
                <p className="text-sm font-medium">Delete sample data</p>
                <p className="text-muted-foreground mt-1 text-sm">
                  Removes every generated order, invoice, payment, and guest.
                  Your real records stay.
                </p>
              </div>
              <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
                <DialogTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                    disabled={busy}
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    Delete
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Delete Sample Data?</DialogTitle>
                    <DialogDescription>
                      This removes every order, invoice, payment, refund,
                      review, and guest that sample data created. Orders and
                      invoices you took yourself are untouched.
                    </DialogDescription>
                  </DialogHeader>
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setConfirmOpen(false)}
                      disabled={isDeleting}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={isDeleting}
                      onClick={() => remove({ restaurantId })}
                    >
                      {isDeleting ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : null}
                      Yes, delete sample data
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
