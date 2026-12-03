import { describe, expect, test } from 'bun:test'
import { checkoutSchemaFor } from '~/app/(menu)/actions/order.validation'
import { guestFieldModeEnum } from '~/db/enums'
import { GUEST_FIELD_MODES } from '~/lib/guest-details'

describe('guest details', () => {
  test('the shared field modes match the database enum', () => {
    expect([...GUEST_FIELD_MODES]).toEqual(guestFieldModeEnum.enumValues)
  })

  test('the checkout form flags each required field the guest left blank', () => {
    const base = {
      restaurantId: 'r',
      tableCode: 'abcdef123456',
      customerName: 'Asha'
    }

    const emailOnly = checkoutSchemaFor({
      guestPhoneMode: 'off',
      guestEmailMode: 'required'
    }).safeParse({ ...base, customerPhone: '', customerEmail: '' })
    expect(emailOnly.error?.issues.map(issue => issue.path)).toEqual([
      ['customerEmail']
    ])

    const both = checkoutSchemaFor({
      guestPhoneMode: 'required',
      guestEmailMode: 'required'
    }).safeParse(base)
    expect(both.error?.issues.map(issue => issue.path)).toEqual([
      ['customerPhone'],
      ['customerEmail']
    ])
  })
})
