'use server'

import { google } from '@ai-sdk/google'
import { generateText, Output } from 'ai'
import { and, asc, count, desc, eq, ilike, inArray, or } from 'drizzle-orm'
import z from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import {
  menuCategoriesTable,
  menuItemImagesTable,
  menuItemsTable,
  restaurantsTable,
  taxClassesTable
} from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { claimMenuImportSlot } from '~/lib/ai-daily-limits'
import { getAuthSession } from '~/lib/auth'
import {
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
  MAX_FILTER_VALUES,
  MAX_MENU_IMPORT_IMAGES,
  MENU_IMPORT_IMAGE_MIME_TYPES
} from '~/lib/constants'
import { getCountry } from '~/lib/country'
import { AppError, AppErrorCode } from '~/lib/errors'
import { normalizeImportedPrices } from '~/lib/menu-import'
import { recordError, recordWideEvent } from '~/lib/otel'
import { assertMenuItemQuota } from '~/lib/plan-limits'
import {
  assertCanManageRestaurant,
  assertMember
} from '~/lib/restaurant-access'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import { likeContains } from '~/lib/search'
import {
  assertOwnedR2Key,
  assertPersistableImageValue,
  confirmUpload,
  deleteOwnedFile,
  isR2Configured,
  isR2Key,
  resolveImageUrl
} from '~/lib/storage'
import {
  assertAtCurrencyScale,
  countryCodeValidation,
  optionalStringValidation,
  optionalTextValidation,
  stringValidation
} from '~/lib/validations'
import { upsertMenuItemSchema } from './menu.validation'

export const upsertMenuItemAction = authActionClient
  .inputSchema(upsertMenuItemSchema)
  .action(
    withWideEvent('upsertMenuItem', async ({ parsedInput, ctx: { user } }) => {
      const { id, imageUrls: rawImageUrls, ...data } = parsedInput
      const imageUrls = (rawImageUrls ?? []).filter(url => url.trim() !== '')

      await assertCanManageRestaurant(data.restaurantId, user.id)
      for (const url of imageUrls) {
        assertPersistableImageValue(url)
      }

      const restaurant = await db.query.restaurantsTable.findFirst({
        where: eq(restaurantsTable.id, data.restaurantId),
        columns: { currencyCode: true }
      })
      if (!restaurant) {
        throw new AppError(AppErrorCode.NOT_FOUND, 'Restaurant not found.')
      }
      assertAtCurrencyScale(data.price, restaurant.currencyCode, 'Price')
      if (data.compareAtPrice) {
        assertAtCurrencyScale(
          data.compareAtPrice,
          restaurant.currencyCode,
          'Compare-at price'
        )
      }

      const newR2Keys = imageUrls.filter(isR2Key)
      let oldImageKeys: string[] = []
      if (id && (isR2Configured() || newR2Keys.length > 0)) {
        const existing = await db
          .select({ url: menuItemImagesTable.url })
          .from(menuItemImagesTable)
          .where(eq(menuItemImagesTable.menuItemId, id))
        oldImageKeys = existing.map(r => r.url).filter(Boolean)
      }

      for (const key of newR2Keys) {
        if (!oldImageKeys.includes(key)) {
          await assertOwnedR2Key(key, data.restaurantId)
        }
      }

      const categoryId = data.categoryId || null
      if (data.status === 'active' && !categoryId) {
        throw new AppError(
          AppErrorCode.BAD_REQUEST,
          'Select a category before setting this item to Active.'
        )
      }
      if (categoryId) {
        const category = await db.query.menuCategoriesTable.findFirst({
          where: and(
            eq(menuCategoriesTable.id, categoryId),
            eq(menuCategoriesTable.restaurantId, data.restaurantId)
          ),
          columns: { id: true }
        })

        if (!category) {
          throw new AppError(AppErrorCode.NOT_FOUND, 'Menu category not found.')
        }
      }

      let taxClassId: string | null = data.taxClassId ? data.taxClassId : null

      if (!data.isTaxable) {
        taxClassId = null
      } else if (taxClassId) {
        const taxClass = await db.query.taxClassesTable.findFirst({
          where: and(
            eq(taxClassesTable.id, taxClassId),
            eq(taxClassesTable.restaurantId, data.restaurantId)
          ),
          columns: { id: true, isActive: true, name: true }
        })

        if (!taxClass) {
          throw new AppError(AppErrorCode.NOT_FOUND, 'Tax class not found.')
        }

        if (!taxClass.isActive) {
          const previousTaxClassId = id
            ? (
                await db.query.menuItemsTable.findFirst({
                  where: and(
                    eq(menuItemsTable.id, id),
                    eq(menuItemsTable.restaurantId, data.restaurantId)
                  ),
                  columns: { taxClassId: true }
                })
              )?.taxClassId
            : null

          if (previousTaxClassId !== taxClassId) {
            throw new AppError(
              AppErrorCode.BAD_REQUEST,
              `${taxClass.name} is inactive. Pick an active tax class for this item.`
            )
          }
        }
      } else {
        const defaultTaxClass = await db.query.taxClassesTable.findFirst({
          where: and(
            eq(taxClassesTable.restaurantId, data.restaurantId),
            eq(taxClassesTable.isDefault, true),
            eq(taxClassesTable.isActive, true)
          ),
          columns: { id: true }
        })

        taxClassId = defaultTaxClass?.id ?? null
      }

      const isTaxable = data.isTaxable && !!taxClassId

      const { compareAtPrice, ...itemFields } = data
      const menuItemData = {
        ...itemFields,
        price: data.price,
        ...(id && compareAtPrice === undefined
          ? {}
          : { compareAtPrice: compareAtPrice || null }),
        categoryId,
        description: data.description || null,
        isTaxable,
        taxClassId
      }

      if (!id) {
        await assertMenuItemQuota(data.restaurantId)
      }

      const result = await db.transaction(async tx => {
        let menuItem

        if (id) {
          const [updated] = await tx
            .update(menuItemsTable)
            .set(menuItemData)
            .where(
              and(
                eq(menuItemsTable.id, id),
                eq(menuItemsTable.restaurantId, data.restaurantId)
              )
            )
            .returning()

          if (!updated) {
            throw new AppError(
              AppErrorCode.NOT_FOUND,
              'Menu item not found or failed to update.'
            )
          }
          menuItem = updated

          await tx
            .delete(menuItemImagesTable)
            .where(eq(menuItemImagesTable.menuItemId, id))
        } else {
          const [inserted] = await tx
            .insert(menuItemsTable)
            .values(menuItemData)
            .returning()

          if (!inserted) {
            throw new AppError(
              AppErrorCode.INTERNAL,
              'Failed to create menu item record.'
            )
          }
          menuItem = inserted
        }

        if (imageUrls.length > 0) {
          await tx.insert(menuItemImagesTable).values(
            imageUrls.map((url, index) => ({
              menuItemId: menuItem.id,
              url,
              sortOrder: index
            }))
          )
        }

        return menuItem
      })

      const confirmedR2Keys = imageUrls.filter(isR2Key)
      const oldR2Keys = oldImageKeys.filter(isR2Key)

      for (const key of confirmedR2Keys) {
        if (!oldR2Keys.includes(key)) {
          await confirmUpload(key, data.restaurantId).catch(err =>
            console.error('confirmUpload failed (non-fatal):', err)
          )
        }
      }
      if (isR2Configured()) {
        for (const key of oldR2Keys) {
          if (!confirmedR2Keys.includes(key)) {
            await deleteOwnedFile(key, data.restaurantId).catch(() => {})
          }
        }
      }

      return result
    })
  )

export const getMenuItemImagesAction = authActionClient
  .inputSchema(
    z.object({ menuItemId: stringValidation, restaurantId: stringValidation })
  )
  .action(
    withWideEvent(
      'getMenuItemImagesAction',
      async ({ parsedInput: { menuItemId, restaurantId }, ctx: { user } }) => {
        await assertMember(restaurantId, user.id)

        const item = await db.query.menuItemsTable.findFirst({
          where: and(
            eq(menuItemsTable.id, menuItemId),
            eq(menuItemsTable.restaurantId, restaurantId)
          ),
          columns: { id: true }
        })
        if (!item) {
          throw new AppError(AppErrorCode.NOT_FOUND, 'Menu item not found.')
        }

        const images = await db
          .select({ url: menuItemImagesTable.url })
          .from(menuItemImagesTable)
          .where(eq(menuItemImagesTable.menuItemId, menuItemId))
          .orderBy(asc(menuItemImagesTable.sortOrder))
        // Return the raw stored key (for round-tripping on save) plus a resolved
        // URL (for rendering the preview in the dialog).
        return images.map(img => ({
          key: img.url,
          resolvedUrl: resolveImageUrl(img.url)
        }))
      }
    )
  )

export async function getItemsFromImages(formData: FormData) {
  const startedAt = Date.now()
  recordWideEvent({
    'action.name': 'getItemsFromImages'
  })

  try {
    const authSession = await getAuthSession()
    if (!authSession?.user) {
      throw new AppError(AppErrorCode.UNAUTHORIZED, 'Unauthorized')
    }

    recordWideEvent({
      'user.id': authSession.user.id
    })

    const images = formData
      .getAll('images')
      .filter((v): v is File => v instanceof File)

    recordWideEvent({
      'input.image_count': images.length
    })

    if (!images.length) {
      recordWideEvent({
        outcome: 'success',
        duration_ms: Date.now() - startedAt,
        'output.item_count': 0
      })
      return []
    }

    if (images.length > MAX_MENU_IMPORT_IMAGES) {
      throw new AppError(
        AppErrorCode.BAD_REQUEST,
        `You can upload at most ${MAX_MENU_IMPORT_IMAGES} images at a time.`
      )
    }

    for (const image of images) {
      if (
        !MENU_IMPORT_IMAGE_MIME_TYPES.includes(
          image.type as (typeof MENU_IMPORT_IMAGE_MIME_TYPES)[number]
        )
      ) {
        throw new AppError(
          AppErrorCode.BAD_REQUEST,
          'Only JPEG and PNG images are supported.'
        )
      }
      if (image.size > MAX_FILE_SIZE_BYTES) {
        throw new AppError(
          AppErrorCode.BAD_REQUEST,
          `Each image must be under ${MAX_FILE_SIZE_MB}MB.`
        )
      }
    }

    // The wizard sends the chosen country so extracted prices can be rounded
    // to that currency's digits before the review step sees them.
    const countryResult = countryCodeValidation.safeParse(
      formData.get('country')
    )
    if (!countryResult.success) {
      throw new AppError(
        AppErrorCode.BAD_REQUEST,
        'Select a country before importing a menu.'
      )
    }
    const currencyCode = getCountry(countryResult.data).currencyCode

    await claimMenuImportSlot(authSession.user.id)

    try {
      const imageData = []
      for (const image of images) {
        imageData.push({
          type: 'image' as const,
          image: await image.arrayBuffer()
        })
      }

      const result = await generateText({
        model: google('gemini-3.8-flash'),
        instructions:
          'You are a professional menu digitizer. Extract menu items from the images provided and return them as a structured JSON list.',
        messages: [{ role: 'user', content: imageData }],
        output: Output.object({
          schema: z.object({
            items: z.array(
              z.object({
                name: stringValidation,
                type: z.enum(['veg', 'non_veg', 'egg', 'vegan']),
                category: z.object({
                  name: stringValidation,
                  description: optionalTextValidation
                }),
                description: optionalTextValidation,
                price: z.number().min(0)
              })
            )
          })
        })
      })

      const items = normalizeImportedPrices(result.output.items, currencyCode)
      recordWideEvent({
        outcome: 'success',
        duration_ms: Date.now() - startedAt,
        'output.item_count': items.length
      })
      return items
    } catch (err) {
      if (err instanceof AppError) throw err
      console.error('Error in getItemsFromImages:', err)
      recordError(err)
      throw new AppError(
        AppErrorCode.INTERNAL,
        'Failed to extract menu items from the images.'
      )
    }
  } catch (err) {
    recordWideEvent({
      duration_ms: Date.now() - startedAt,
      outcome: 'error',
      ...(err instanceof AppError
        ? {
            'error.name': err.name,
            'error.code': err.code,
            'error.message': err.message,
            'error.expected': true
          }
        : {
            'error.expected': false,
            'error.message': err instanceof Error ? err.message : String(err)
          })
    })
    throw err
  }
}

export const deleteMenuItemAction = authActionClient
  .inputSchema(
    z.object({ id: stringValidation, restaurantId: stringValidation })
  )
  .action(
    withWideEvent(
      'deleteMenuItemAction',
      async ({ parsedInput: { id, restaurantId }, ctx: { user } }) => {
        await assertCanManageRestaurant(restaurantId, user.id)

        const [deleted] = await db
          .delete(menuItemsTable)
          .where(
            and(
              eq(menuItemsTable.id, id),
              eq(menuItemsTable.restaurantId, restaurantId)
            )
          )
          .returning()

        if (!deleted) {
          throw new AppError(
            AppErrorCode.NOT_FOUND,
            'Menu item not found or failed to delete.'
          )
        }

        return deleted
      }
    )
  )

export const getMenuItemsAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      ...getPaginationSchema(),
      ...getSortSchema(['name', 'price', 'sortOrder', 'createdAt']),
      search: optionalStringValidation,
      filters: z
        .object({
          categoryId: z
            .array(stringValidation)
            .max(MAX_FILTER_VALUES)
            .optional(),
          type: z
            .array(z.enum(['veg', 'non_veg', 'egg', 'vegan']))
            .max(MAX_FILTER_VALUES)
            .optional(),
          status: z
            .array(z.enum(['draft', 'active', 'archived']))
            .max(MAX_FILTER_VALUES)
            .optional(),
          isAvailable: z.array(z.boolean()).max(MAX_FILTER_VALUES).optional()
        })
        .optional()
    })
  )
  .action(
    withWideEvent(
      'getMenuItemsAction',
      async ({ parsedInput, ctx: { user } }) => {
        const {
          restaurantId,
          page,
          limit,
          sortBy,
          sortOrder,
          search,
          filters
        } = parsedInput

        await assertMember(restaurantId, user.id)

        const where = and(
          eq(menuItemsTable.restaurantId, restaurantId),
          search
            ? or(
                ilike(menuItemsTable.name, likeContains(search)),
                ilike(menuItemsTable.description, likeContains(search)),
                ilike(menuCategoriesTable.name, likeContains(search))
              )
            : undefined,
          filters?.categoryId && filters.categoryId.length > 0
            ? inArray(menuItemsTable.categoryId, filters.categoryId)
            : undefined,
          filters?.type && filters.type.length > 0
            ? inArray(menuItemsTable.type, filters.type)
            : undefined,
          filters?.status && filters.status.length > 0
            ? inArray(menuItemsTable.status, filters.status)
            : undefined,
          filters?.isAvailable && filters.isAvailable.length > 0
            ? inArray(menuItemsTable.isAvailable, filters.isAvailable)
            : undefined
        )

        const sortColumn = menuItemsTable[sortBy || 'sortOrder']

        const items = await db
          .select({
            id: menuItemsTable.id,
            name: menuItemsTable.name,
            description: menuItemsTable.description,
            price: menuItemsTable.price,
            compareAtPrice: menuItemsTable.compareAtPrice,
            type: menuItemsTable.type,
            status: menuItemsTable.status,
            isAvailable: menuItemsTable.isAvailable,
            isFeatured: menuItemsTable.isFeatured,
            sortOrder: menuItemsTable.sortOrder,
            categoryName: menuCategoriesTable.name,
            categoryId: menuItemsTable.categoryId,
            isTaxable: menuItemsTable.isTaxable,
            taxClassId: menuItemsTable.taxClassId,
            createdAt: menuItemsTable.createdAt
          })
          .from(menuItemsTable)
          .leftJoin(
            menuCategoriesTable,
            eq(menuItemsTable.categoryId, menuCategoriesTable.id)
          )
          .where(where)
          .orderBy(
            sortOrder === SortOrderEnum.ASC
              ? asc(sortColumn)
              : desc(sortColumn),
            asc(menuItemsTable.name)
          )
          .limit(limit)
          .offset((page - 1) * limit)

        const total = await db
          .select({ count: count() })
          .from(menuItemsTable)
          .leftJoin(
            menuCategoriesTable,
            eq(menuItemsTable.categoryId, menuCategoriesTable.id)
          )
          .where(where)

        return [items, total[0]?.count || 0] as const
      }
    )
  )
