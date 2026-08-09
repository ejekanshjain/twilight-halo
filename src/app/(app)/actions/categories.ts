'use server'

import { and, asc, count, desc, eq, ilike, ne, or } from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import { menuCategoriesTable, menuItemsTable } from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { AppError, AppErrorCode, rethrowUniqueViolation } from '~/lib/errors'
import { assertMenuCategoriesQuota } from '~/lib/plan-limits'
import {
  assertCanManageRestaurant,
  assertMember
} from '~/lib/restaurant-access'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import { likeContains } from '~/lib/search'
import {
  assertOwnedR2Key,
  confirmUpload,
  deleteOwnedFile,
  isR2Configured,
  isR2Key,
  resolveImageUrl
} from '~/lib/storage'
import { optionalStringValidation, stringValidation } from '~/lib/validations'
import { upsertCategorySchema } from './categories.validation'

const DUPLICATE_CATEGORY_MESSAGE =
  'A category with this name already exists. Choose a different name.'

export const upsertCategoryAction = authActionClient
  .inputSchema(upsertCategorySchema)
  .action(
    withWideEvent(
      'upsertCategoryAction',
      async ({ parsedInput, ctx: { user } }) => {
        const { id, ...data } = parsedInput

        await assertCanManageRestaurant(data.restaurantId, user.id)

        const nameTaken = await db.query.menuCategoriesTable.findFirst({
          where: and(
            eq(menuCategoriesTable.restaurantId, data.restaurantId),
            eq(menuCategoriesTable.name, data.name),
            id ? ne(menuCategoriesTable.id, id) : undefined
          ),
          columns: { id: true }
        })
        if (nameTaken) {
          throw new AppError(AppErrorCode.CONFLICT, DUPLICATE_CATEGORY_MESSAGE)
        }

        if (id) {
          const existing = await db.query.menuCategoriesTable.findFirst({
            where: and(
              eq(menuCategoriesTable.id, id),
              eq(menuCategoriesTable.restaurantId, data.restaurantId)
            ),
            columns: { imageUrl: true }
          })

          const newKey = data.imageUrl || null
          const oldKey = existing?.imageUrl || null
          const newIsR2Key = isR2Key(newKey)
          const oldIsR2Key = isR2Key(oldKey)

          if (isR2Configured() && newIsR2Key && newKey !== oldKey) {
            await assertOwnedR2Key(newKey, data.restaurantId)
          }

          let updated
          try {
            ;[updated] = await db
              .update(menuCategoriesTable)
              .set({
                ...data,
                imageUrl: data.imageUrl || null,
                description: data.description || null
              })
              .where(
                and(
                  eq(menuCategoriesTable.id, id),
                  eq(menuCategoriesTable.restaurantId, data.restaurantId)
                )
              )
              .returning()
          } catch (error) {
            rethrowUniqueViolation(error, DUPLICATE_CATEGORY_MESSAGE)
          }

          if (!updated) {
            throw new AppError(
              AppErrorCode.NOT_FOUND,
              'Category not found or failed to update.'
            )
          }

          if (isR2Configured()) {
            if (newIsR2Key && newKey !== oldKey) {
              await confirmUpload(
                newKey,
                data.restaurantId,
                oldIsR2Key ? oldKey : null
              ).catch(err =>
                console.error('confirmUpload failed (non-fatal):', err)
              )
            } else if (!newKey && oldIsR2Key) {
              await deleteOwnedFile(oldKey, data.restaurantId).catch(() => {})
            }
          }

          return updated
        }

        await assertMenuCategoriesQuota(data.restaurantId)

        const newKey = data.imageUrl || null
        const newIsR2Key = isR2Key(newKey)

        if (isR2Configured() && newIsR2Key) {
          await assertOwnedR2Key(newKey, data.restaurantId)
        }

        let inserted
        try {
          ;[inserted] = await db
            .insert(menuCategoriesTable)
            .values({
              ...data,
              imageUrl: data.imageUrl || null,
              description: data.description || null
            })
            .returning()
        } catch (error) {
          rethrowUniqueViolation(error, DUPLICATE_CATEGORY_MESSAGE)
        }

        if (!inserted) {
          throw new AppError(
            AppErrorCode.INTERNAL,
            'Failed to create category record.'
          )
        }

        if (isR2Configured() && newIsR2Key) {
          await confirmUpload(newKey, data.restaurantId).catch(err =>
            console.error('confirmUpload failed (non-fatal):', err)
          )
        }

        return inserted
      }
    )
  )

export const deleteCategoryAction = authActionClient
  .inputSchema(
    z.object({ id: stringValidation, restaurantId: stringValidation })
  )
  .action(
    withWideEvent(
      'deleteCategoryAction',
      async ({ parsedInput: { id, restaurantId }, ctx: { user } }) => {
        await assertCanManageRestaurant(restaurantId, user.id)

        const [activeItems] = await db
          .select({ count: count() })
          .from(menuItemsTable)
          .where(
            and(
              eq(menuItemsTable.categoryId, id),
              eq(menuItemsTable.restaurantId, restaurantId),
              eq(menuItemsTable.status, 'active')
            )
          )

        const activeCount = activeItems?.count ?? 0
        if (activeCount > 0) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            activeCount === 1
              ? 'This category still has 1 active menu item. Assign it another category on the Menu page, then delete this category.'
              : `This category still has ${activeCount} active menu items. Assign them another category on the Menu page, then delete this category.`
          )
        }

        const [deleted] = await db
          .delete(menuCategoriesTable)
          .where(
            and(
              eq(menuCategoriesTable.id, id),
              eq(menuCategoriesTable.restaurantId, restaurantId)
            )
          )
          .returning()

        if (!deleted) {
          throw new AppError(
            AppErrorCode.NOT_FOUND,
            'Category not found or failed to delete.'
          )
        }

        return deleted
      }
    )
  )

async function getCategories(restaurantId: string) {
  const categories = await db
    .select()
    .from(menuCategoriesTable)
    .where(eq(menuCategoriesTable.restaurantId, restaurantId))
    .orderBy(asc(menuCategoriesTable.sortOrder), asc(menuCategoriesTable.name))

  return categories
}

export const getCategoriesAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      ...getPaginationSchema(),
      ...getSortSchema(['name', 'sortOrder', 'createdAt']),
      search: optionalStringValidation
    })
  )
  .action(
    withWideEvent(
      'getCategoriesAction',
      async ({
        parsedInput: { restaurantId, page, limit, sortBy, sortOrder, search },
        ctx: { user }
      }) => {
        await assertMember(restaurantId, user.id)

        const where = and(
          eq(menuCategoriesTable.restaurantId, restaurantId),
          search
            ? or(
                ilike(menuCategoriesTable.name, likeContains(search)),
                ilike(menuCategoriesTable.description, likeContains(search))
              )
            : undefined
        )

        const sortColumn = menuCategoriesTable[sortBy || 'sortOrder']

        const [results, total] = await Promise.all([
          db.query.menuCategoriesTable.findMany({
            where,
            limit,
            offset: (page - 1) * limit,
            orderBy: [
              sortOrder === SortOrderEnum.ASC
                ? asc(sortColumn)
                : desc(sortColumn),
              asc(menuCategoriesTable.name)
            ]
          }),
          db.select({ count: count() }).from(menuCategoriesTable).where(where)
        ])

        // imageUrl stays the raw stored key (for round-tripping on save);
        // imageResolvedUrl is the renderable URL used for the dialog preview.
        const resolved = results.map(c => ({
          ...c,
          imageResolvedUrl: resolveImageUrl(c.imageUrl)
        }))

        return [resolved, total[0]?.count || 0] as const
      }
    )
  )

export const getCategoryOptionsAction = authActionClient
  .inputSchema(z.string())
  .action(
    withWideEvent(
      'getCategoryOptionsAction',
      async ({ parsedInput: restaurantId, ctx: { user } }) => {
        await assertMember(restaurantId, user.id)
        return await getCategories(restaurantId)
      }
    )
  )
