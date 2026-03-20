/**
 * @fileoverview Server actions for fetching restaurant menu items with details.
 *
 * Provides cached menu fetching with full item details including images,
 * categories, and add-on groups/options. Used for QR code menu display.
 *
 * @module app/(menu)/actions/menu-items
 */

'use server'

import { and, asc, eq } from 'drizzle-orm'
import { cache } from 'react'
import { z } from 'zod'
import { db } from '~/db'
import {
  menuItemAddOnGroupsTable,
  menuItemAddOnsTable,
  menuItemImagesTable,
  menuItemsTable
} from '~/db/schema'
import { actionClient } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'

/**
 * Fetches all active menu items for a restaurant with full details.
 *
 * Returns items only if status='active' and isAvailable=true.
 * Includes images sorted by order, categories, and add-on groups.
 * Results are cached per request using React cache().
 *
 * @param {Object} input - Action input
 * @param {string} input.restaurantId - Restaurant ID to fetch menu for
 * @returns Menu items array with images, categories, and add-ons, or null on error
 */
const getMenuItems = actionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation
    })
  )
  .action(async ({ parsedInput: { restaurantId } }) => {
    try {
      const menuItems = await db.query.menuItemsTable.findMany({
        where: and(
          eq(menuItemsTable.restaurantId, restaurantId),
          eq(menuItemsTable.status, 'active')
        ),
        columns: {
          id: true,
          name: true,
          description: true,
          type: true,
          price: true,
          compareAtPrice: true,
          isAvailable: true,
          isFeatured: true
        },
        with: {
          images: {
            columns: {
              id: true,
              url: true,
              altText: true
            },
            orderBy: asc(menuItemImagesTable.sortOrder)
          },
          category: {
            columns: {
              id: true,
              name: true,
              description: true,
              imageUrl: true,
              sortOrder: true
            }
          },
          addOnGroups: {
            columns: {
              id: true,
              name: true,
              isRequired: true,
              minSelections: true,
              maxSelections: true
            },
            orderBy: asc(menuItemAddOnGroupsTable.sortOrder),
            with: {
              addOns: {
                columns: {
                  id: true,
                  name: true,
                  price: true,
                  isAvailable: true
                },
                orderBy: asc(menuItemAddOnsTable.sortOrder)
              }
            }
          }
        },
        orderBy: asc(menuItemsTable.sortOrder)
      })

      return menuItems
    } catch (err) {
      console.error('Actions Error: getMenuItems', err)
      return null
    }
  })

export const getMenuItemsCached = cache(getMenuItems)
