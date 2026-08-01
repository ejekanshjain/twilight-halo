/**
 * Menu item diet/type values.
 *
 * Client-safe: no DB/drizzle imports. Keep in sync with
 * `menuItemTypeEnum` in `~/db/enums`.
 */

export const MENU_ITEM_TYPES = ['veg', 'non_veg', 'egg', 'vegan'] as const

export type MenuItemType = (typeof MENU_ITEM_TYPES)[number]
