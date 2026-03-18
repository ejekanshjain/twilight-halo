import { createId } from '@paralleldrive/cuid2'
import { cookies } from 'next/headers'
import { db } from '~/db'
import { cartsTable } from '~/db/schema'
import { CART_COOKIE_MAX_AGE, CART_SESSION_COOKIE_NAME } from '~/lib/constants'

export const handleCartSession = async (restaurantId: string) => {
  const cookieName = `${CART_SESSION_COOKIE_NAME}_${restaurantId}`
  const cookieStore = await cookies()

  let cartSessionId = cookieStore.get(cookieName)?.value

  if (!cartSessionId) {
    cartSessionId = cartsTable.id.defaultFn
      ? (cartsTable.id.defaultFn() as string)
      : createId()
  }

  await db
    .insert(cartsTable)
    .values({
      id: cartSessionId,
      restaurantId
    })
    .onConflictDoNothing()

  cookieStore.set(cookieName, cartSessionId, {
    httpOnly: true,
    secure: true,
    maxAge: CART_COOKIE_MAX_AGE,
    sameSite: 'lax',
    path: '/'
  })

  return cartSessionId
}

export type CartItem = {
  id: string
  itemId: string
  name: string
  quantity: number
  price: number
  compareAtPrice: number
  imageUrl?: string | null
  imageAltText?: string | null
  isTaxable: boolean
  taxClassId?: string | null
  error: boolean
}

export const getCartItemsHelper = async (cartSessionId: string) => {
  const cartItems: CartItem[] = []

  return cartItems
}
