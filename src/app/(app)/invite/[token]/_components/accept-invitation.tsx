'use client'

import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  LogOut,
  Mail,
  Store
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button } from '~/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '~/components/ui/card'
import { Separator } from '~/components/ui/separator'
import { signOut } from '~/lib/auth-client'
import { roleArticle } from '~/lib/rbac'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import {
  toastErrorMessage,
  toastIfActionFailed,
  toastSuccessMessage
} from '~/lib/toast-message'
import {
  acceptInvitationAction,
  declineInvitationAction,
  getInvitationByTokenAction
} from '../../../actions/members'

export function AcceptInvitation({ token }: { token: string }) {
  const router = useRouter()
  const [accepting, setAccepting] = useState(false)
  const [declining, setDeclining] = useState(false)

  const { data, isLoading, error } = useSafeActionQuery(
    `invitation-${token}`,
    getInvitationByTokenAction,
    { token },
    { retry: false }
  )

  if (isLoading) {
    return (
      <Card className="w-full max-w-md">
        <CardContent className="flex flex-col items-center justify-center py-12">
          <Loader2 className="text-primary h-8 w-8 animate-spin" />
          <p className="text-muted-foreground mt-4 text-sm">
            Loading invitation…
          </p>
        </CardContent>
      </Card>
    )
  }

  if (error || !data) {
    return (
      <InvitationError
        title="Unable to load invitation"
        message={
          error?.message ||
          "We couldn't load this invitation. Please check the link and try again."
        }
      />
    )
  }

  if (!data.ok) {
    if (data.reason === 'wrong_account') {
      return (
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="bg-destructive/10 mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full">
              <AlertCircle className="text-destructive size-6" />
            </div>
            <CardTitle className="text-xl">Wrong account</CardTitle>
            <CardDescription className="space-y-2">
              <span className="block">
                This invitation was sent to{' '}
                <strong className="text-foreground">{data.maskedEmail}</strong>.
              </span>
              <span className="block">
                You are signed in as{' '}
                <strong className="text-foreground">
                  {data.currentUserEmail}
                </strong>
                .
              </span>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground text-center text-sm">
              Sign out and sign back in with the invited account to accept this
              invitation.
            </p>
          </CardContent>
          <CardFooter>
            <Button
              variant="outline"
              className="w-full"
              onClick={async () => {
                await signOut()
                router.replace(
                  `/login?callbackUrl=${encodeURIComponent(`/invite/${token}`)}`
                )
              }}
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sign out and switch account
            </Button>
          </CardFooter>
        </Card>
      )
    }

    return (
      <InvitationError
        title="Invitation not found"
        message="This invitation link is invalid or no longer exists."
      />
    )
  }

  const { invitation } = data

  if (invitation.status === 'accepted') {
    return (
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="bg-success/10 mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full">
            <CheckCircle2 className="text-success size-6" />
          </div>
          <CardTitle className="text-xl">Invitation already accepted</CardTitle>
          <CardDescription>
            You&apos;ve already joined{' '}
            <strong>{invitation.restaurant.name}</strong>.
          </CardDescription>
        </CardHeader>
        <CardFooter className="flex flex-col gap-2">
          <Button asChild className="w-full">
            <Link href={`/app/${invitation.restaurant.id}/dashboard`}>
              Go to {invitation.restaurant.name}
            </Link>
          </Button>
        </CardFooter>
      </Card>
    )
  }

  if (invitation.status === 'revoked') {
    return (
      <InvitationError
        title="Invitation Revoked"
        message="The owner has cancelled this invitation. Please contact them if you think this is a mistake."
      />
    )
  }

  if (invitation.status === 'declined') {
    return (
      <InvitationError
        title="Invitation Declined"
        message="You declined this invitation. Ask the restaurant owner to send a new one if you change your mind."
      />
    )
  }

  if (invitation.status === 'expired') {
    return (
      <InvitationError
        title="Invitation Expired"
        message="This invitation link has expired. Ask the restaurant owner to send you a new one."
      />
    )
  }

  async function handleAccept() {
    if (!data?.ok) return
    setAccepting(true)
    try {
      const result = await acceptInvitationAction({ token })
      if (toastIfActionFailed(result)) return
      if (!result?.data) {
        toastErrorMessage('Failed to accept invitation.')
        return
      }
      toastSuccessMessage(`Welcome to ${data.invitation.restaurant.name}!`)
      router.replace(`/app/${result.data.restaurantId}/dashboard`)
    } finally {
      setAccepting(false)
    }
  }

  async function handleDecline() {
    setDeclining(true)
    try {
      const result = await declineInvitationAction({ token })
      if (toastIfActionFailed(result)) return
      toastSuccessMessage('Invitation declined.')
      router.replace('/app')
    } finally {
      setDeclining(false)
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="space-y-1 text-center">
        <div className="bg-primary/10 mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full">
          <Store className="text-primary size-6" />
        </div>
        <CardTitle className="text-2xl font-bold">
          Join {invitation.restaurant.name}
        </CardTitle>
        <CardDescription>
          {invitation.invitedBy?.name || 'A team member'} has invited you to
          join as{' '}
          <span className="text-foreground font-medium">
            {roleArticle(invitation.role)}
          </span>
          .
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="bg-muted/50 flex items-center gap-3 rounded-lg border p-3">
          <Mail className="text-muted-foreground size-4 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-muted-foreground text-xs">Invited email</p>
            <p className="truncate text-sm font-medium">{invitation.email}</p>
          </div>
        </div>
        <p className="text-muted-foreground text-center text-xs">
          By accepting, you&apos;ll get access to {invitation.restaurant.name}
          &apos;s workspace.
        </p>
      </CardContent>
      <CardFooter className="flex flex-col gap-2">
        <Button
          className="w-full"
          onClick={handleAccept}
          disabled={accepting || declining}
        >
          {accepting ? 'Accepting…' : 'Accept invitation'}
        </Button>
        <Separator className="my-1" />
        <Button
          variant="ghost"
          className="text-muted-foreground w-full text-xs"
          onClick={handleDecline}
          disabled={accepting || declining}
        >
          {declining ? 'Declining…' : 'Decline and go to dashboard'}
        </Button>
      </CardFooter>
    </Card>
  )
}

function InvitationError({
  title,
  message
}: {
  title: string
  message: string
}) {
  return (
    <Card className="w-full max-w-md">
      <CardHeader className="text-center">
        <div className="bg-destructive/10 mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full">
          <AlertCircle className="text-destructive size-6" />
        </div>
        <CardTitle className="text-xl">{title}</CardTitle>
        <CardDescription>{message}</CardDescription>
      </CardHeader>
      <CardFooter>
        <Button asChild variant="outline" className="w-full">
          <Link href="/app">Back to dashboard</Link>
        </Button>
      </CardFooter>
    </Card>
  )
}
