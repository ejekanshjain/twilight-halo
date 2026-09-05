'use server'

import { and, asc, count, eq, inArray, notInArray } from 'drizzle-orm'
import { db } from '~/db'
import {
  menuItemAddOnGroupsTable,
  menuItemAddOnsTable,
  menuItemsTable,
  restaurantsTable
} from '~/db/schema'
import { MAX_ADD_ON_GROUPS_PER_ITEM } from '~/lib/constants'
import { AppError, AppErrorCode } from '~/lib/errors'
import {
  assertCanManageRestaurant,
  assertMember
} from '~/lib/restaurant-access'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import { assertAtCurrencyScale } from '~/lib/validations'
import {
  deleteAddOnGroupSchema,
  menuItemAddOnGroupsSchema,
  upsertAddOnGroupSchema
} from './add-ons.validation'

/** The menu item must belong to the restaurant the caller was checked against. */
async function loadMenuItem(restaurantId: string, menuItemId: string) {
  const item = await db.query.menuItemsTable.findFirst({
    where: and(
      eq(menuItemsTable.id, menuItemId),
      eq(menuItemsTable.restaurantId, restaurantId)
    ),
    columns: { id: true, name: true, price: true }
  })
  if (!item) {
    throw new AppError(AppErrorCode.NOT_FOUND, 'Menu item not found.')
  }
  return item
}

function loadGroups(menuItemId: string) {
  return db.query.menuItemAddOnGroupsTable.findMany({
    where: eq(menuItemAddOnGroupsTable.menuItemId, menuItemId),
    orderBy: [
      asc(menuItemAddOnGroupsTable.sortOrder),
      asc(menuItemAddOnGroupsTable.createdAt)
    ],
    with: {
      addOns: {
        orderBy: [
          asc(menuItemAddOnsTable.sortOrder),
          asc(menuItemAddOnsTable.createdAt)
        ]
      }
    }
  })
}

/** Add-on groups of one menu item, with their options, for the management page. */
export const getMenuItemAddOnGroupsAction = authActionClient
  .inputSchema(menuItemAddOnGroupsSchema)
  .action(
    withWideEvent(
      'getMenuItemAddOnGroups',
      async ({ parsedInput: { restaurantId, menuItemId }, ctx: { user } }) => {
        await assertMember(restaurantId, user.id)
        const item = await loadMenuItem(restaurantId, menuItemId)
        const groups = await loadGroups(menuItemId)
        return { item, groups }
      }
    )
  )

/**
 * Create or update one add-on group together with its options.
 *
 * Options that carry an id are updated in place so carts and past orders keep
 * their link. Options missing from the list are deleted, and the rest are
 * inserted. Option order follows the order of the list.
 */
export const upsertAddOnGroupAction = authActionClient
  .inputSchema(upsertAddOnGroupSchema)
  .action(
    withWideEvent(
      'upsertAddOnGroup',
      async ({ parsedInput, ctx: { user } }) => {
        const { id, restaurantId, menuItemId, addOns, ...group } = parsedInput

        await assertCanManageRestaurant(restaurantId, user.id)
        await loadMenuItem(restaurantId, menuItemId)

        const restaurant = await db.query.restaurantsTable.findFirst({
          where: eq(restaurantsTable.id, restaurantId),
          columns: { currencyCode: true }
        })
        if (!restaurant) {
          throw new AppError(AppErrorCode.NOT_FOUND, 'Restaurant not found.')
        }
        for (const addOn of addOns) {
          assertAtCurrencyScale(addOn.price, restaurant.currencyCode, 'Price')
        }

        if (!id) {
          const [row] = await db
            .select({ count: count() })
            .from(menuItemAddOnGroupsTable)
            .where(eq(menuItemAddOnGroupsTable.menuItemId, menuItemId))
          if ((row?.count ?? 0) >= MAX_ADD_ON_GROUPS_PER_ITEM) {
            throw new AppError(
              AppErrorCode.BAD_REQUEST,
              `A menu item can have up to ${MAX_ADD_ON_GROUPS_PER_ITEM} add-on groups. Delete one before adding another.`
            )
          }
        }

        const keptIds = addOns
          .map(addOn => addOn.id)
          .filter((value): value is string => Boolean(value))

        const groupId = await db.transaction(async tx => {
          let savedGroupId: string

          if (id) {
            const [updated] = await tx
              .update(menuItemAddOnGroupsTable)
              .set({ ...group, updatedAt: new Date() })
              .where(
                and(
                  eq(menuItemAddOnGroupsTable.id, id),
                  eq(menuItemAddOnGroupsTable.menuItemId, menuItemId)
                )
              )
              .returning({ id: menuItemAddOnGroupsTable.id })
            if (!updated) {
              throw new AppError(
                AppErrorCode.NOT_FOUND,
                'Add-on group not found.'
              )
            }
            savedGroupId = updated.id

            // Every kept id has to belong to this group. A foreign id would let
            // a caller move an option, and its order history, between items.
            if (keptIds.length > 0) {
              const owned = await tx
                .select({ id: menuItemAddOnsTable.id })
                .from(menuItemAddOnsTable)
                .where(
                  and(
                    eq(menuItemAddOnsTable.groupId, savedGroupId),
                    inArray(menuItemAddOnsTable.id, keptIds)
                  )
                )
              if (owned.length !== keptIds.length) {
                throw new AppError(
                  AppErrorCode.BAD_REQUEST,
                  'One of the options does not belong to this group. Reload the page and try again.'
                )
              }
            }

            await tx
              .delete(menuItemAddOnsTable)
              .where(
                keptIds.length > 0
                  ? and(
                      eq(menuItemAddOnsTable.groupId, savedGroupId),
                      notInArray(menuItemAddOnsTable.id, keptIds)
                    )
                  : eq(menuItemAddOnsTable.groupId, savedGroupId)
              )
          } else {
            if (keptIds.length > 0) {
              throw new AppError(
                AppErrorCode.BAD_REQUEST,
                'A new group cannot reuse existing options.'
              )
            }
            const [inserted] = await tx
              .insert(menuItemAddOnGroupsTable)
              .values({ ...group, menuItemId })
              .returning({ id: menuItemAddOnGroupsTable.id })
            if (!inserted) {
              throw new AppError(
                AppErrorCode.INTERNAL,
                'Failed to create add-on group.'
              )
            }
            savedGroupId = inserted.id
          }

          for (const [index, addOn] of addOns.entries()) {
            const values = {
              name: addOn.name,
              price: addOn.price,
              isAvailable: addOn.isAvailable,
              sortOrder: index
            }
            if (addOn.id) {
              await tx
                .update(menuItemAddOnsTable)
                .set({ ...values, updatedAt: new Date() })
                .where(eq(menuItemAddOnsTable.id, addOn.id))
            } else {
              await tx
                .insert(menuItemAddOnsTable)
                .values({ ...values, groupId: savedGroupId })
            }
          }

          return savedGroupId
        })

        const saved = await db.query.menuItemAddOnGroupsTable.findFirst({
          where: eq(menuItemAddOnGroupsTable.id, groupId),
          with: {
            addOns: { orderBy: [asc(menuItemAddOnsTable.sortOrder)] }
          }
        })
        if (!saved) {
          throw new AppError(
            AppErrorCode.INTERNAL,
            'Failed to save add-on group.'
          )
        }
        return saved
      }
    )
  )

/** Delete a group and its options. Past orders keep the option names they recorded. */
export const deleteAddOnGroupAction = authActionClient
  .inputSchema(deleteAddOnGroupSchema)
  .action(
    withWideEvent(
      'deleteAddOnGroup',
      async ({ parsedInput: { restaurantId, groupId }, ctx: { user } }) => {
        await assertCanManageRestaurant(restaurantId, user.id)

        const [deleted] = await db
          .delete(menuItemAddOnGroupsTable)
          .where(
            and(
              eq(menuItemAddOnGroupsTable.id, groupId),
              inArray(
                menuItemAddOnGroupsTable.menuItemId,
                db
                  .select({ id: menuItemsTable.id })
                  .from(menuItemsTable)
                  .where(eq(menuItemsTable.restaurantId, restaurantId))
              )
            )
          )
          .returning({ id: menuItemAddOnGroupsTable.id })

        if (!deleted) {
          throw new AppError(AppErrorCode.NOT_FOUND, 'Add-on group not found.')
        }
        return { success: true }
      }
    )
  )
