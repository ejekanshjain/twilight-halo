'use server'

import { google } from '@ai-sdk/google'
import { generateText, Output } from 'ai'
import { and, eq } from 'drizzle-orm'
import { cache } from 'react'
import { z } from 'zod'
import { db } from '~/db'
import {
  fileUploadsTable,
  invoicesTable,
  menuCategoriesTable,
  menuItemsTable,
  restaurantsTable,
  restaurantTablesTable,
  restaurantUsersTable,
  salesOrdersTable
} from '~/db/schema'
import { claimThemeGenerationSlot } from '~/lib/ai-daily-limits'
import { countryFieldIssues, getCountry, type CountryInfo } from '~/lib/country'
import { AppError, AppErrorCode } from '~/lib/errors'
import { grantTrial } from '~/lib/plan-assignments'
import { getRestaurantPlanCached, planRequired } from '~/lib/plan-limits'
import { assertCanManageRestaurant } from '~/lib/restaurant-access'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import { setupIndiaTaxConfig } from '~/lib/setup-india-tax-config'
import { setupUkTaxConfig } from '~/lib/setup-uk-tax-config'
import {
  assertOwnedR2Key,
  assertPersistableImageValue,
  confirmUpload,
  deleteOwnedFile,
  isR2Configured,
  isR2Key,
  resolveImageUrl
} from '~/lib/storage'
import { THEME_COLOR_KEYS } from '~/lib/theme'
import { stringValidation } from '~/lib/validations'
import {
  createRestaurantWithMenuSchema,
  deleteRestaurantSchema,
  generateThemeFromPromptSchema,
  updateRestaurantSettingsSchema,
  updateRestaurantThemeSchema
} from './restaurants.validation'

/**
 * Tax ids the country declares, uppercased and null when empty. Ids the
 * country does not use are dropped even when the client sends them.
 */
function taxIdColumns(
  country: CountryInfo,
  data: { gstin?: string; pan?: string; taxNumber?: string }
) {
  const keep = (key: 'gstin' | 'pan' | 'taxNumber') =>
    country.taxIds.some(field => field.key === key)
      ? data[key]?.trim().toUpperCase() || null
      : null
  return {
    gstin: keep('gstin'),
    pan: keep('pan'),
    taxNumber: keep('taxNumber')
  }
}

export const createRestaurantAction = authActionClient
  .inputSchema(createRestaurantWithMenuSchema)
  .action(
    withWideEvent('createRestaurantAction', async ({ parsedInput, ctx }) => {
      const { menuItems, ...data } = parsedInput

      const { slug } = data
      const country = getCountry(data.country)
      const restaurantData = {
        ...data,
        // Countries without postal codes store an empty string.
        postalCode: country.postalCode ? data.postalCode : '',
        billingEmail: data.billingEmail || null,
        currencyCode: country.currencyCode,
        taxRounding: country.taxRounding,
        roundingMode: country.roundingMode,
        ...taxIdColumns(country, data)
      }

      const existing = await db.query.restaurantsTable.findFirst({
        where: (table, { eq }) => eq(table.slug, slug)
      })

      if (existing) {
        throw new AppError(
          AppErrorCode.CONFLICT,
          'A restaurant with this slug already exists.'
        )
      }

      const result = await db.transaction(async tx => {
        let taxClassId: string | undefined

        const [inserted] = await tx
          .insert(restaurantsTable)
          .values({
            ...restaurantData,
            ownerId: ctx.user.id
          })
          .returning()

        if (!inserted)
          throw new AppError(
            AppErrorCode.INTERNAL,
            'Failed to create restaurant record.'
          )
        const restaurantId = inserted.id
        const restaurantRecord = inserted

        if (inserted.country === 'IN') {
          const { GST5Id } = await setupIndiaTaxConfig(tx, restaurantId)
          taxClassId = GST5Id as string
        } else if (inserted.country === 'GB') {
          const { VAT20Id } = await setupUkTaxConfig(tx, restaurantId)
          taxClassId = VAT20Id as string
        }

        await tx.insert(restaurantUsersTable).values({
          restaurantId,
          userId: ctx.user.id,
          role: 'owner'
        })

        const tableCount = parsedInput.numberOfTables
        if (tableCount > 0) {
          const tableInserts = Array.from({ length: tableCount }, (_, i) => ({
            restaurantId,
            name: `Table ${i + 1}`,
            slug: `table-${i + 1}`,
            capacity: 4,
            isActive: true
          }))
          await tx.insert(restaurantTablesTable).values(tableInserts)
        }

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
              price: item.price,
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

        await grantTrial(restaurantId, ctx.user.id, tx)

        return restaurantRecord
      })

      return result
    })
  )

export const getRestaurants = authActionClient.action(
  withWideEvent('getRestaurants', async ({ ctx: { user } }) => {
    const restaurants = await db
      .select({
        id: restaurantsTable.id,
        name: restaurantsTable.name,
        slug: restaurantsTable.slug,
        role: restaurantUsersTable.role,
        logoUrl: restaurantsTable.logoUrl
      })
      .from(restaurantsTable)
      .innerJoin(
        restaurantUsersTable,
        eq(restaurantsTable.id, restaurantUsersTable.restaurantId)
      )
      .where(eq(restaurantUsersTable.userId, user.id))
      .orderBy(restaurantsTable.name)
    return restaurants.map(r => ({
      ...r,
      logoUrl: resolveImageUrl(r.logoUrl)
    }))
  })
)

export const getRestaurantsCached = cache(getRestaurants)

export const getRestaurantById = authActionClient
  .inputSchema(stringValidation)
  .action(
    withWideEvent(
      'getRestaurantById',
      async ({ parsedInput: restaurantId, ctx: { user } }) => {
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
      }
    )
  )

export const getRestaurantByIdCached = cache(getRestaurantById)

export const getRestaurantSettingsAction = authActionClient
  .inputSchema(stringValidation)
  .action(
    withWideEvent(
      'getRestaurantSettingsAction',
      async ({ parsedInput: restaurantId, ctx: { user } }) => {
        const [restaurant] = await db
          .select({
            id: restaurantsTable.id,
            name: restaurantsTable.name,
            slug: restaurantsTable.slug,
            phone: restaurantsTable.phone,
            email: restaurantsTable.email,
            billingEmail: restaurantsTable.billingEmail,
            addressLine1: restaurantsTable.addressLine1,
            addressLine2: restaurantsTable.addressLine2,
            city: restaurantsTable.city,
            state: restaurantsTable.state,
            postalCode: restaurantsTable.postalCode,
            country: restaurantsTable.country,
            currencyCode: restaurantsTable.currencyCode,
            timezone: restaurantsTable.timezone,
            taxRounding: restaurantsTable.taxRounding,
            roundingMode: restaurantsTable.roundingMode,
            enableOrdering: restaurantsTable.enableOrdering,
            enablePayment: restaurantsTable.enablePayment,
            guestPhoneMode: restaurantsTable.guestPhoneMode,
            guestEmailMode: restaurantsTable.guestEmailMode,
            gstin: restaurantsTable.gstin,
            pan: restaurantsTable.pan,
            taxNumber: restaurantsTable.taxNumber,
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
          throw new AppError(AppErrorCode.NOT_FOUND, 'Restaurant not found.')
        }

        const plan = await getRestaurantPlanCached(restaurantId)

        return {
          restaurant: {
            ...restaurant,
            phone: restaurant.phone ?? '',
            email: restaurant.email ?? '',
            billingEmail: restaurant.billingEmail ?? '',
            addressLine2: restaurant.addressLine2 ?? '',
            state: restaurant.state ?? '',
            gstin: restaurant.gstin ?? '',
            pan: restaurant.pan ?? '',
            taxNumber: restaurant.taxNumber ?? '',
            logoUrl: restaurant.logoUrl ?? '',
            theme: restaurant.theme ?? { light: {}, dark: {} },
            isOwner: restaurant.ownerId === user.id
          },
          plan: plan
            ? {
                name: plan.name,
                enableOrdering: plan.enableOrdering,
                enableInvoicing: plan.enableInvoicing,
                enablePayments: plan.enablePayments,
                enableTheme: plan.enableTheme
              }
            : null
        }
      }
    )
  )

export const deleteRestaurantAction = authActionClient
  .inputSchema(deleteRestaurantSchema)
  .action(
    withWideEvent(
      'deleteRestaurantAction',
      async ({ parsedInput: { restaurantId }, ctx: { user } }) => {
        const restaurant = await db.query.restaurantsTable.findFirst({
          where: and(
            eq(restaurantsTable.id, restaurantId),
            eq(restaurantsTable.ownerId, user.id)
          ),
          columns: { id: true }
        })

        if (!restaurant) {
          throw new AppError(
            AppErrorCode.FORBIDDEN,
            'You do not have permission to delete this restaurant.'
          )
        }

        await db.transaction(async tx => {
          // Unlink and mark the restaurant's uploads as temp so the
          // cleanup-temp-uploads job deletes them from R2; the restaurant row
          // (and everything that cascades from it) is removed below.
          await tx
            .update(fileUploadsTable)
            .set({ isTemp: true, restaurantId: null })
            .where(eq(fileUploadsTable.restaurantId, restaurantId))

          await tx
            .delete(salesOrdersTable)
            .where(eq(salesOrdersTable.restaurantId, restaurantId))
          await tx
            .delete(invoicesTable)
            .where(eq(invoicesTable.restaurantId, restaurantId))

          await tx
            .delete(restaurantsTable)
            .where(eq(restaurantsTable.id, restaurantId))
        })
      }
    )
  )

export const updateRestaurantSettingsAction = authActionClient
  .inputSchema(updateRestaurantSettingsSchema)
  .action(
    withWideEvent(
      'updateRestaurantSettingsAction',
      async ({ parsedInput, ctx: { user } }) => {
        const restaurant = await db.query.restaurantsTable.findFirst({
          where: eq(restaurantsTable.id, parsedInput.id),
          columns: {
            id: true,
            ownerId: true,
            slug: true,
            logoUrl: true,
            country: true
          }
        })

        if (!restaurant) {
          throw new AppError(AppErrorCode.NOT_FOUND, 'Restaurant not found.')
        }

        await assertCanManageRestaurant(restaurant.id, user.id)
        assertPersistableImageValue(parsedInput.logoUrl)

        const country = getCountry(restaurant.country)
        const countryIssue = countryFieldIssues(country.code, parsedInput)[0]
        if (countryIssue) {
          throw new AppError(AppErrorCode.BAD_REQUEST, countryIssue.message)
        }

        if (
          parsedInput.slug !== restaurant.slug &&
          !parsedInput.confirmSlugChange
        ) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'Changing the URL slug invalidates every printed QR code. Confirm the change and reprint your codes.'
          )
        }

        const slugExists = await db.query.restaurantsTable.findFirst({
          where: (table, { and, eq, ne }) =>
            and(eq(table.slug, parsedInput.slug), ne(table.id, parsedInput.id)),
          columns: { id: true }
        })

        if (slugExists) {
          throw new AppError(
            AppErrorCode.CONFLICT,
            'A restaurant with this slug already exists.'
          )
        }

        const plan = await getRestaurantPlanCached(parsedInput.id)
        planRequired(plan)

        if (parsedInput.enableOrdering && !plan.enableOrdering) {
          throw new AppError(
            AppErrorCode.FEATURE_NOT_INCLUDED,
            `Your ${plan.name} plan does not include online ordering.`
          )
        }

        if (parsedInput.enablePayment && !plan.enablePayments) {
          throw new AppError(
            AppErrorCode.FEATURE_NOT_INCLUDED,
            `Your ${plan.name} plan does not include payments.`
          )
        }

        const newLogoKey = parsedInput.logoUrl || null
        const oldLogoKey = restaurant.logoUrl || null
        const newLogoIsR2Key = isR2Key(newLogoKey)
        const oldLogoIsR2Key = isR2Key(oldLogoKey)

        if (newLogoIsR2Key && newLogoKey !== oldLogoKey) {
          await assertOwnedR2Key(newLogoKey, restaurant.id)
        }

        const [updated] = await db
          .update(restaurantsTable)
          .set({
            name: parsedInput.name,
            slug: parsedInput.slug,
            phone: parsedInput.phone || null,
            email: parsedInput.email || null,
            billingEmail: parsedInput.billingEmail || null,
            addressLine1: parsedInput.addressLine1,
            addressLine2: parsedInput.addressLine2 || null,
            city: parsedInput.city,
            state: parsedInput.state || null,
            postalCode: country.postalCode ? parsedInput.postalCode : '',
            timezone: parsedInput.timezone,
            ...taxIdColumns(country, parsedInput),
            taxRounding: parsedInput.taxRounding,
            roundingMode: parsedInput.roundingMode,
            logoUrl: parsedInput.logoUrl || null,
            enableOrdering: parsedInput.enableOrdering,
            enablePayment: parsedInput.enablePayment,
            guestPhoneMode: parsedInput.guestPhoneMode,
            guestEmailMode: parsedInput.guestEmailMode,
            updatedAt: new Date()
          })
          .where(eq(restaurantsTable.id, parsedInput.id))
          .returning()

        if (newLogoIsR2Key && newLogoKey !== oldLogoKey) {
          await confirmUpload(
            newLogoKey,
            restaurant.id,
            oldLogoIsR2Key ? oldLogoKey : null
          )
        } else if (!newLogoKey && oldLogoIsR2Key && isR2Configured()) {
          await deleteOwnedFile(oldLogoKey, restaurant.id).catch(() => {})
        }

        return updated
      }
    )
  )

export const updateRestaurantThemeAction = authActionClient
  .inputSchema(updateRestaurantThemeSchema)
  .action(
    withWideEvent(
      'updateRestaurantThemeAction',
      async ({ parsedInput, ctx: { user } }) => {
        await assertCanManageRestaurant(parsedInput.restaurantId, user.id)

        const plan = await getRestaurantPlanCached(parsedInput.restaurantId)
        planRequired(plan)
        if (!plan.enableTheme) {
          throw new AppError(
            AppErrorCode.FEATURE_NOT_INCLUDED,
            `Your ${plan.name} plan does not include theme customization.`
          )
        }

        const [updated] = await db
          .update(restaurantsTable)
          .set({ theme: parsedInput.theme, updatedAt: new Date() })
          .where(eq(restaurantsTable.id, parsedInput.restaurantId))
          .returning({ theme: restaurantsTable.theme })

        return updated
      }
    )
  )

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
    .number()
    .describe(
      'Border radius as a decimal rem string: "0"=sharp, "0.5"=slightly rounded, "0.625"=default, "1"=rounded, "1.5"=pill'
    )
    .optional()
})

export const generateThemeFromPromptAction = authActionClient
  .inputSchema(generateThemeFromPromptSchema)
  .action(
    withWideEvent(
      'generateThemeFromPromptAction',
      async ({ parsedInput, ctx: { user } }) => {
        await assertCanManageRestaurant(parsedInput.restaurantId, user.id)

        const plan = await getRestaurantPlanCached(parsedInput.restaurantId)
        planRequired(plan)
        if (!plan.enableTheme) {
          throw new AppError(
            AppErrorCode.FEATURE_NOT_INCLUDED,
            'Your current plan does not include theme customization. Upgrade to use AI theme generation.'
          )
        }

        await claimThemeGenerationSlot(parsedInput.restaurantId)

        const result = await generateText({
          model: google('gemini-3.8-flash'),
          instructions: `You are a professional UI/UX color system designer specializing in restaurant digital menus.
Generate a complete, beautiful, and cohesive color theme for a restaurant menu.

STRICT RULES:
- ALL color values MUST be valid 6-digit hex codes starting with # (e.g., #1a2b3c, #ffffff)
- Light mode: use backgrounds from #f5f5f5 to #ffffff with dark text and high contrast
- Dark mode: use backgrounds from #0f0f0f to #1e1e1e with light text and high contrast
- Minimum 4.5:1 contrast ratio between any background and its paired foreground color
- "primary" should be the most distinctive brand color reflecting the restaurant personality
- "secondary", "muted", "accent" should be harmonious, less prominent variants
- "border", "input", "ring" should be subtle (near the background but distinguishable)
- radius is a decimal string, such as "0.5" for slight rounding, "0" for sharp corners, or "1.5" for pronounced rounding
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
      }
    )
  )
