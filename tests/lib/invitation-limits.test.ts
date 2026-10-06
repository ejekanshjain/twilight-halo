import { describe, expect, test } from 'bun:test'
import {
  INVITATION_RESEND_COOLDOWN_MINUTES,
  INVITATION_RESEND_COOLDOWN_MS
} from '~/lib/constants'
import { assertInvitationResendCooldown } from '~/lib/invitation-limits'

describe('invitation resend cooldown', () => {
  test('allows a resend after the cooldown elapses', () => {
    const now = new Date('2026-06-15T12:00:00.000Z')
    const lastSentAt = new Date(now.getTime() - INVITATION_RESEND_COOLDOWN_MS)

    expect(() => assertInvitationResendCooldown(lastSentAt, now)).not.toThrow()
  })

  test('blocks a resend inside the cooldown window', () => {
    const now = new Date('2026-06-15T12:00:00.000Z')
    const lastSentAt = new Date(now.getTime() - 60_000)

    expect(() => assertInvitationResendCooldown(lastSentAt, now)).toThrow(
      `${INVITATION_RESEND_COOLDOWN_MINUTES} minutes`
    )
  })
})
