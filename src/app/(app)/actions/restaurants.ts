'use server'

import { google } from '@ai-sdk/google'
import { generateText, Output } from 'ai'
import { and, eq } from 'drizzle-orm'
import { cache } from 'react'
import { z } from 'zod'
import { db } from '~/db'
import {
  menuCategoriesTable,
  menuItemsTable,
  restaurantsTable,
  restaurantTablesTable,
  restaurantUsersTable
} from '~/db/schema'
import {
  assertMenuItemQuota,
  assertRestaurantQuota,
  getUserActivePlanCached,
  planRequired
} from '~/lib/plan-limits'
import { assertCanManageRestaurant } from '~/lib/restaurant-access'
import { authActionClient } from '~/lib/safe-action'
import { setupIndiaTaxConfig } from '~/lib/setup-india-tax-config'
import { THEME_COLOR_KEYS } from '~/lib/theme'
import { stringValidation } from '~/lib/validations'
import {
  generateThemeFromPromptSchema,
  updateRestaurantSettingsSchema,
  updateRestaurantThemeSchema,
  upsertRestaurantWithMenuSchema
} from './restaurants.validation'

export const upsertRestaurantAction = authActionClient
  .inputSchema(upsertRestaurantWithMenuSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const { id, menuItems, ...data } = parsedInput
      const { slug } = data
      const restaurantData = {
        ...data,
        gstin: data.country === 'India' ? data.gstin : null,
        pan: data.country === 'India' ? data.pan : null
      }

      const existing = await db.query.restaurantsTable.findFirst({
        where: (table, { eq, and, ne }) =>
          id
            ? and(eq(table.slug, slug), ne(table.id, id))
            : eq(table.slug, slug)
      })

      if (existing) {
        throw new Error('A restaurant with this slug already exists.')
      }

      if (!id) {
        const plan = await getUserActivePlanCached(ctx.user.id)
        planRequired(plan)

        await assertRestaurantQuota(ctx.user.id)

        const tableCount = parsedInput.numberOfTables
        if (tableCount > plan.maxTablesPerRestaurant) {
          throw new Error(
            `Your ${plan.name} plan allows up to ${plan.maxTablesPerRestaurant} tables per restaurant.`
          )
        }

        if (menuItems && menuItems.length > plan.maxMenuItems) {
          throw new Error(
            `Your ${plan.name} plan allows up to ${plan.maxMenuItems} menu items per restaurant.`
          )
        }
        if (menuItems && menuItems.length > 0) {
          const uniqueCategoryNames = [
            ...new Set(menuItems.map(item => item.category.name.trim()))
          ]

          const categoryLimit = Math.ceil(plan.maxMenuItems / 4)
          if (uniqueCategoryNames.length > categoryLimit) {
            throw new Error(
              `Your ${plan.name} plan allows up to ${categoryLimit} categories per restaurant.`
            )
          }
        }
      } else if (menuItems && menuItems.length > 0) {
        await assertMenuItemQuota(id, menuItems.length)
      }

      const result = await db.transaction(async tx => {
        let restaurantId = id
        let restaurantRecord

        let taxClassId: string | undefined

        if (id) {
          const [updated] = await tx
            .update(restaurantsTable)
            .set(restaurantData)
            .where(eq(restaurantsTable.id, id))
            .returning()
          restaurantRecord = updated
        } else {
          const [inserted] = await tx
            .insert(restaurantsTable)
            .values({
              ...restaurantData,
              ownerId: ctx.user.id
            })
            .returning()

          if (!inserted) throw new Error('Failed to create restaurant record')
          restaurantId = inserted.id
          restaurantRecord = inserted

          if (inserted.country === 'India') {
            const { GST5Id } = await setupIndiaTaxConfig(tx, restaurantId)
            taxClassId = GST5Id as string
          }

          await tx.insert(restaurantUsersTable).values({
            restaurantId: inserted.id,
            userId: ctx.user.id,
            role: 'owner'
          })

          const tableCount = parsedInput.numberOfTables || 10
          if (tableCount > 0) {
            const tableInserts = Array.from({ length: tableCount }, (_, i) => ({
              restaurantId: inserted.id,
              name: `Table ${i + 1}`,
              slug: `table-${i + 1}`,
              capacity: 4,
              isActive: true
            }))
            await tx.insert(restaurantTablesTable).values(tableInserts)
          }
        }

        if (!restaurantId) throw new Error('Failed to save restaurant record')

        if (menuItems && menuItems.length > 0) {
          const categoriesMap = new Map<string, string>()
          const uniqueCategoryNames = [
            ...new Set(menuItems.map(item => item.category.name.trim()))
          ]

          for (const catName of uniqueCategoryNames) {
            const [catRecord] = await tx
              .insert(menuCategoriesTable)
              .values({
                restaurantId,
                name: catName,
                sortOrder: 0
              })
              .onConflictDoUpdate({
                target: [
                  menuCategoriesTable.restaurantId,
                  menuCategoriesTable.name
                ],
                set: { name: catName }
              })
              .returning()

            if (catRecord) {
              categoriesMap.set(catName, catRecord.id)
            }
          }

          await tx.insert(menuItemsTable).values(
            menuItems.map((item, index) => ({
              restaurantId,
              name: item.name,
              type: item.type,
              price: item.price.toString(),
              description: item.description || null,
              categoryId: categoriesMap.get(item.category.name.trim()) || null,
              sortOrder: index,
              status: 'active' as const,
              isAvailable: true,
              isTaxable: !!taxClassId,
              taxClassId
            }))
          )
        }

        return restaurantRecord
      })

      return result
    } catch (err: any) {
      console.error('Failed to upsert restaurant:', err)
      throw new Error(
        err.message ||
          'An unexpected error occurred while saving the restaurant.'
      )
    }
  })

export const getRestaurants = authActionClient.action(
  async ({ ctx: { user } }) => {
    try {
      const restaurants = await db
        .select({
          id: restaurantsTable.id,
          name: restaurantsTable.name,
          slug: restaurantsTable.slug,
          role: restaurantUsersTable.role
        })
        .from(restaurantsTable)
        .innerJoin(
          restaurantUsersTable,
          eq(restaurantsTable.id, restaurantUsersTable.restaurantId)
        )
        .where(eq(restaurantUsersTable.userId, user.id))
        .orderBy(restaurantsTable.name)
      return restaurants
    } catch (err) {
      console.error('Actions Error: getRestaurants', err)
      return null
    }
  }
)

export const getRestaurantsCached = cache(getRestaurants)

export const getRestaurantById = authActionClient
  .inputSchema(stringValidation)
  .action(async ({ parsedInput: restaurantId, ctx: { user } }) => {
    try {
      const restaurants = await db
        .select({
          id: restaurantsTable.id,
          name: restaurantsTable.name,
          slug: restaurantsTable.slug,
          role: restaurantUsersTable.role,
          currencyCode: restaurantsTable.currencyCode,
          timezone: restaurantsTable.timezone
        })
        .from(restaurantsTable)
        .innerJoin(
          restaurantUsersTable,
          eq(restaurantsTable.id, restaurantUsersTable.restaurantId)
        )
        .where(
          and(
            eq(restaurantUsersTable.userId, user.id),
            eq(restaurantsTable.id, restaurantId)
          )
        )
        .orderBy(restaurantsTable.name)
      return restaurants[0]
    } catch (err) {
      console.error('Actions Error: getRestaurantById', err)
      return null
    }
  })

export const getRestaurantByIdCached = cache(getRestaurantById)

export const getRestaurantSettingsAction = authActionClient
  .inputSchema(stringValidation)
  .action(async ({ parsedInput: restaurantId, ctx: { user } }) => {
    try {
      const [restaurant] = await db
        .select({
          id: restaurantsTable.id,
          name: restaurantsTable.name,
          slug: restaurantsTable.slug,
          phone: restaurantsTable.phone,
          email: restaurantsTable.email,
          addressLine1: restaurantsTable.addressLine1,
          addressLine2: restaurantsTable.addressLine2,
          city: restaurantsTable.city,
          state: restaurantsTable.state,
          postalCode: restaurantsTable.postalCode,
          country: restaurantsTable.country,
          currencyCode: restaurantsTable.currencyCode,
          timezone: restaurantsTable.timezone,
          enableOrdering: restaurantsTable.enableOrdering,
          enablePayment: restaurantsTable.enablePayment,
          gstin: restaurantsTable.gstin,
          pan: restaurantsTable.pan,
          logoUrl: restaurantsTable.logoUrl,
          theme: restaurantsTable.theme,
          ownerId: restaurantsTable.ownerId,
          role: restaurantUsersTable.role
        })
        .from(restaurantsTable)
        .innerJoin(
          restaurantUsersTable,
          eq(restaurantsTable.id, restaurantUsersTable.restaurantId)
        )
        .where(
          and(
            eq(restaurantsTable.id, restaurantId),
            eq(restaurantUsersTable.userId, user.id)
          )
        )

      if (!restaurant) {
        throw new Error('Restaurant not found.')
      }

      const plan = await getUserActivePlanCached(restaurant.ownerId)

      return {
        restaurant: {
          ...restaurant,
          country: (restaurant.country === 'USA' ? 'USA' : 'India') as
            | 'India'
            | 'USA',
          currencyCode: (restaurant.currencyCode === 'USD' ? 'USD' : 'INR') as
            | 'INR'
            | 'USD',
          phone: restaurant.phone ?? '',
          email: restaurant.email ?? '',
          addressLine2: restaurant.addressLine2 ?? '',
          state: restaurant.state ?? '',
          gstin: restaurant.gstin ?? '',
          pan: restaurant.pan ?? '',
          logoUrl: restaurant.logoUrl ?? '',
          theme: restaurant.theme ?? { light: {}, dark: {} },
          isOwner: restaurant.ownerId === user.id
        },
        plan: plan
          ? {
              name: plan.name,
              enableOrdering: plan.enableOrdering,
              enablePayments: plan.enablePayments,
              enableTheme: plan.enableTheme
            }
          : null
      }
    } catch (err: any) {
      console.error('Actions Error: getRestaurantSettingsAction', err)
      throw new Error(err.message || 'Failed to load restaurant settings.')
    }
  })

export const deleteRestaurantAction = authActionClient
  .inputSchema(stringValidation)
  .action(async ({ parsedInput: restaurantId, ctx: { user } }) => {
    try {
      const restaurant = await db.query.restaurantsTable.findFirst({
        where: and(
          eq(restaurantsTable.id, restaurantId),
          eq(restaurantsTable.ownerId, user.id)
        ),
        columns: { id: true }
      })

      if (!restaurant) {
        throw new Error('You do not have permission to delete this restaurant.')
      }

      await db
        .delete(restaurantsTable)
        .where(eq(restaurantsTable.id, restaurantId))
    } catch (err: any) {
      console.error('Actions Error: deleteRestaurantAction', err)
      throw new Error(err.message || 'Failed to delete restaurant.')
    }
  })

export const updateRestaurantSettingsAction = authActionClient
  .inputSchema(updateRestaurantSettingsSchema)
  .action(async ({ parsedInput, ctx: { user } }) => {
    try {
      const restaurant = await db.query.restaurantsTable.findFirst({
        where: eq(restaurantsTable.id, parsedInput.id),
        columns: { id: true, ownerId: true, slug: true }
      })

      if (!restaurant) {
        throw new Error('Restaurant not found.')
      }

      await assertCanManageRestaurant(restaurant.id, user.id)

      const slugExists = await db.query.restaurantsTable.findFirst({
        where: (table, { and, eq, ne }) =>
          and(eq(table.slug, parsedInput.slug), ne(table.id, parsedInput.id)),
        columns: { id: true }
      })

      if (slugExists) {
        throw new Error('A restaurant with this slug already exists.')
      }

      const plan = await getUserActivePlanCached(restaurant.ownerId)
      planRequired(plan)

      if (parsedInput.enableOrdering && !plan.enableOrdering) {
        throw new Error(
          `Your ${plan.name} plan does not include online ordering.`
        )
      }

      if (parsedInput.enablePayment && !plan.enablePayments) {
        throw new Error(`Your ${plan.name} plan does not include payments.`)
      }

      const [updated] = await db
        .update(restaurantsTable)
        .set({
          name: parsedInput.name,
          slug: parsedInput.slug,
          phone: parsedInput.phone || null,
          email: parsedInput.email || null,
          addressLine1: parsedInput.addressLine1,
          addressLine2: parsedInput.addressLine2 || null,
          city: parsedInput.city,
          state: parsedInput.state || null,
          postalCode: parsedInput.postalCode,
          country: parsedInput.country,
          currencyCode: parsedInput.currencyCode,
          timezone: parsedInput.timezone,
          gstin: parsedInput.country === 'India' ? parsedInput.gstin : null,
          pan: parsedInput.country === 'India' ? parsedInput.pan : null,
          logoUrl: parsedInput.logoUrl || null,
          enableOrdering: parsedInput.enableOrdering,
          enablePayment: parsedInput.enablePayment,
          updatedAt: new Date()
        })
        .where(eq(restaurantsTable.id, parsedInput.id))
        .returning()

      return updated
    } catch (err: any) {
      console.error('Actions Error: updateRestaurantSettingsAction', err)
      return null
    }
  })

export const updateRestaurantThemeAction = authActionClient
  .inputSchema(updateRestaurantThemeSchema)
  .action(async ({ parsedInput, ctx: { user } }) => {
    try {
      await assertCanManageRestaurant(parsedInput.restaurantId, user.id)

      const [updated] = await db
        .update(restaurantsTable)
        .set({ theme: parsedInput.theme, updatedAt: new Date() })
        .where(eq(restaurantsTable.id, parsedInput.restaurantId))
        .returning({ theme: restaurantsTable.theme })

      return updated
    } catch (err: any) {
      console.error('Actions Error: updateRestaurantThemeAction', err)
      throw new Error(err.message || 'Failed to update theme.')
    }
  })

const hexColorField = z
  .string()
  .describe('A valid hex color code, e.g. #1a2b3c')
const colorSetSchema = z.object(
  Object.fromEntries(
    THEME_COLOR_KEYS.map(key => [key, hexColorField])
  ) as Record<(typeof THEME_COLOR_KEYS)[number], typeof hexColorField>
)
const generatedThemeOutputSchema = z.object({
  light: colorSetSchema,
  dark: colorSetSchema,
  radius: z
    .string()
    .describe(
      'Border radius as a decimal rem string: "0"=sharp, "0.5"=slightly rounded, "0.625"=default, "1"=rounded, "1.5"=pill'
    )
    .optional()
})

export const generateThemeFromPromptAction = authActionClient
  .inputSchema(generateThemeFromPromptSchema)
  .action(async ({ parsedInput, ctx: { user } }) => {
    try {
      await assertCanManageRestaurant(parsedInput.restaurantId, user.id)

      const restaurant = await db.query.restaurantsTable.findFirst({
        where: eq(restaurantsTable.id, parsedInput.restaurantId),
        columns: { ownerId: true }
      })
      if (!restaurant) throw new Error('Restaurant not found.')

      const plan = await getUserActivePlanCached(restaurant.ownerId)
      planRequired(plan)
      if (!plan.enableTheme) {
        throw new Error(
          'Your current plan does not include theme customization. Upgrade to use AI theme generation.'
        )
      }

      const result = await generateText({
        model: google('gemini-3.1-flash-lite-preview'),
        system: `You are a professional UI/UX color system designer specializing in restaurant digital menus.
Generate a complete, beautiful, and cohesive color theme for a restaurant menu.

STRICT RULES:
- ALL color values MUST be valid 6-digit hex codes starting with # (e.g., #1a2b3c, #ffffff)
- Light mode: use very light backgrounds (#f5f5f5 to #ffffff) with very dark text - ensure high contrast
- Dark mode: use very dark backgrounds (#0f0f0f to #1e1e1e) with very light text - ensure high contrast
- Minimum 4.5:1 contrast ratio between any background and its paired foreground color
- "primary" should be the most distinctive brand color reflecting the restaurant personality
- "secondary", "muted", "accent" should be harmonious, less prominent variants
- "border", "input", "ring" should be subtle (near the background but distinguishable)
- radius is a decimal number as a string (e.g. "0.5" for slightly rounded, "0" for sharp, "1.5" for very rounded)
- Both light and dark palettes must look great and be faithful to the restaurant description`,
        messages: [
          {
            role: 'user',
            content: `Generate a complete color theme for a restaurant described as: ${parsedInput.prompt}`
          }
        ],
        output: Output.object({ schema: generatedThemeOutputSchema })
      })

      return {
        light: result.output.light,
        dark: result.output.dark,
        radius: result.output.radius
      }
    } catch (err: any) {
      console.error('Actions Error: generateThemeFromPromptAction', err)
      throw new Error(err.message || 'Failed to generate theme.')
    }
  })
