'use client'

import { useState } from 'react'
import { Button } from '~/components/ui/button'
import { oauth2 } from '~/lib/auth-client'
import { toastErrorMessage } from '~/lib/toast-message'

/**
 * Allow or cancel an AI tool's connection request. Either answer sends you
 * back to the AI tool, which learns the outcome from the redirect.
 */
export function ConsentButtons({ canAllow }: { canAllow: boolean }) {
  const [pending, setPending] = useState<'allow' | 'cancel' | null>(null)

  async function answer(accept: boolean) {
    setPending(accept ? 'allow' : 'cancel')
    const { data, error } = await oauth2.consent({ accept })
    if (error || !data?.url) {
      toastErrorMessage(
        error?.message ||
          'Your answer did not reach the AI tool. Start connecting again from the AI tool.'
      )
      setPending(null)
      return
    }
    window.location.assign(data.url)
  }

  return (
    <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Button
        variant="outline"
        disabled={pending !== null}
        onClick={() => answer(false)}
      >
        {pending === 'cancel' ? 'Canceling…' : 'Cancel'}
      </Button>
      {canAllow && (
        <Button disabled={pending !== null} onClick={() => answer(true)}>
          {pending === 'allow' ? 'Connecting…' : 'Allow Access'}
        </Button>
      )}
    </div>
  )
}
