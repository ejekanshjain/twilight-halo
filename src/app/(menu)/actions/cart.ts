'use server'

import { z } from 'zod'
import { actionClient } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'
import { getCartItemsHelper, handleCartSession } from './lib'

export const getCartItems = actionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation
    })
  )
  .action(async ({ parsedInput: { restaurantId } }) => {
    const cartSessionId = await handleCartSession(restaurantId)
    return await getCartItemsHelper(cartSessionId)
  })

export const addToCart = actionClient.action(async () => {})

export const updateCartItemQuantity = actionClient.action(async () => {})

export const removeCartItem = actionClient.action(async () => {})
