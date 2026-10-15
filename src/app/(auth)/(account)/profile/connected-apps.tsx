'use client'

import { useQueryClient } from '@tanstack/react-query'
import { Check, Copy } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import {
  disconnectAppAction,
  getConnectedAppsAction
} from '~/app/actions/connected-apps'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '~/components/ui/alert-dialog'
import { Button } from '~/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '~/components/ui/card'
import { Field, FieldDescription, FieldLabel } from '~/components/ui/field'
import { Input } from '~/components/ui/input'
import { Skeleton } from '~/components/ui/skeleton'
import { formatDate } from '~/lib/format-date'
import {
  useSafeActionMutation,
  useSafeActionQuery
} from '~/lib/safe-action-client'
import {
  toastActionError,
  toastErrorMessage,
  toastSuccessMessage
} from '~/lib/toast-message'

const QUERY_KEY = 'connected-apps'

type ConnectedApp = NonNullable<
  Awaited<ReturnType<typeof getConnectedAppsAction>>['data']
>['apps'][number]

/** Profile card: the connector address and the AI tools you approved. */
export function ConnectedApps() {
  const queryClient = useQueryClient()
  const { data, isPending } = useSafeActionQuery(
    QUERY_KEY,
    getConnectedAppsAction
  )
  const [disconnecting, setDisconnecting] = useState<ConnectedApp | null>(null)
  const [copied, setCopied] = useState(false)

  const { mutate: disconnect } = useSafeActionMutation(disconnectAppAction, {
    // The dialog clears `disconnecting` as it closes, so read the name from
    // the list, which still holds the app until the refetch below.
    onSuccess: (_, { consentId }) => {
      const app = data?.apps.find(item => item.id === consentId)
      toastSuccessMessage(`Disconnected ${app?.name ?? 'the app'}`)
      setDisconnecting(null)
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY] })
    },
    onError: error => toastActionError(error, 'Failed to disconnect the app')
  })

  async function copyAddress(address: string) {
    try {
      await navigator.clipboard.writeText(address)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toastErrorMessage(
        'Your browser blocked copying. Select the address and copy it yourself.'
      )
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Connected Apps</CardTitle>
        <CardDescription>
          Let ChatGPT, Claude, and other AI tools read reports and records for
          restaurants you own or manage.{' '}
          <Link
            href="/docs/ai-tools"
            className="text-primary underline-offset-4 hover:underline"
          >
            How to connect
          </Link>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {isPending || !data ? (
          <Skeleton className="h-20 w-full" />
        ) : (
          <>
            <Field>
              <FieldLabel htmlFor="mcp-server-url">
                Connector address
              </FieldLabel>
              <div className="flex gap-2">
                <Input
                  id="mcp-server-url"
                  readOnly
                  value={data.serverUrl}
                  onFocus={event => event.currentTarget.select()}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => copyAddress(data.serverUrl)}
                >
                  {copied ? (
                    <Check className="size-4" />
                  ) : (
                    <Copy className="size-4" />
                  )}
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
              <FieldDescription>
                Paste it into your AI tool&apos;s connector settings, then sign
                in and approve access.
              </FieldDescription>
            </Field>

            {data.apps.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                No AI tools are connected.
              </p>
            ) : (
              <ul className="divide-y rounded-md border">
                {data.apps.map(app => (
                  <li
                    key={app.id}
                    className="flex items-center justify-between gap-4 px-4 py-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-sm font-medium">{app.name}</p>
                      <p className="text-muted-foreground truncate text-xs">
                        {app.host && app.host !== app.name
                          ? `${app.host} · `
                          : ''}
                        Connected {formatDate(app.connectedAt, { short: true })}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDisconnecting(app)}
                    >
                      Disconnect
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </CardContent>

      <AlertDialog
        open={!!disconnecting}
        onOpenChange={next => !next && setDisconnecting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Disconnect {disconnecting?.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              It stops reading your restaurant data on its next request. To use
              it again, connect it from the AI tool.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep Connected</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() =>
                disconnecting && disconnect({ consentId: disconnecting.id })
              }
            >
              Disconnect
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
