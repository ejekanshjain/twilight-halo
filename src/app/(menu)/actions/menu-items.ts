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
import { resolveImageUrl } from '~/lib/storage'
import { stringValidation } from '~/lib/validations'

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

      return menuItems.map(item => ({
        ...item,
        images: item.images.map(img => ({
          ...img,
          url: resolveImageUrl(img.url) ?? img.url
        })),
        category: item.category
          ? {
              ...item.category,
              imageUrl: resolveImageUrl(item.category.imageUrl)
            }
          : null
      }))
    } catch (err) {
      console.error('Actions Error: getMenuItems', err)
      return null
    }
  })

export const getMenuItemsCached = cache(getMenuItems)
