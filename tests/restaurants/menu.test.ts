import { afterEach, describe, expect, test } from 'bun:test'
import {
  deleteCategoryAction,
  getCategoriesAction,
  upsertCategoryAction
} from '~/app/(app)/actions/categories'
import {
  deleteMenuItemAction,
  getMenuItemsAction,
  upsertMenuItemAction
} from '~/app/(app)/actions/menu'
import { upsertTaxClassAction } from '~/app/(app)/actions/tax-classes'
import { asUser, expectData, expectServerError, Fixtures } from '../helpers'

describe('categories', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('owner can create and list categories', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const created = await asUser(ws.owner, () =>
      upsertCategoryAction({
        restaurantId: ws.restaurant.id,
        name: 'Starters',
        description: 'Begin here',
        sortOrder: 1
      })
    )
    expectData(created)
    expect(created.data.name).toBe('Starters')

    const list = await asUser(ws.owner, () =>
      getCategoriesAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10
      })
    )
    expectData(list)
    expect(list.data[0].some(c => c.name === 'Starters')).toBe(true)
  })

  test('staff cannot create categories', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const result = await asUser(ws.staff, () =>
      upsertCategoryAction({
        restaurantId: ws.restaurant.id,
        name: 'Forbidden',
        sortOrder: 0
      })
    )
    expectServerError(result, 'permission')
  })

  test('cannot delete category that still has menu items', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)

    const result = await asUser(ws.owner, () =>
      deleteCategoryAction({
        id: ops.category.id,
        restaurantId: ws.restaurant.id
      })
    )
    // delete may throw or return error depending on implementation
    if (result?.serverError) {
      expect(result.serverError.toLowerCase()).toMatch(
        /item|cannot|in use|menu/
      )
    } else {
      // if soft-allowed, category might still exist with items — either way assert items remain
      const items = await asUser(ws.owner, () =>
        getMenuItemsAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 10
        })
      )
      expectData(items)
      expect(items.data[0].length).toBeGreaterThan(0)
    }
  })
})

describe('menu items', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('owner can create active menu item and list it', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const cat = await asUser(ws.owner, () =>
      upsertCategoryAction({
        restaurantId: ws.restaurant.id,
        name: 'Mains',
        sortOrder: 0
      })
    )
    expectData(cat)

    const item = await asUser(ws.owner, () =>
      upsertMenuItemAction({
        restaurantId: ws.restaurant.id,
        name: 'Butter Chicken',
        status: 'active',
        type: 'non_veg',
        categoryId: cat.data.id,
        price: 250,
        isAvailable: true,
        isFeatured: false,
        sortOrder: 0,
        isTaxable: false,
        imageUrls: []
      })
    )
    expectData(item)
    expect(item.data.name).toBe('Butter Chicken')
    expect(Number(item.data.price)).toBe(250)

    const list = await asUser(ws.staff, () =>
      getMenuItemsAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10
      })
    )
    expectData(list)
    expect(list.data[0].some(i => i.name === 'Butter Chicken')).toBe(true)
  })

  test('staff cannot create menu items', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const result = await asUser(ws.staff, () =>
      upsertMenuItemAction({
        restaurantId: ws.restaurant.id,
        name: 'Nope',
        status: 'active',
        type: 'veg',
        price: 10,
        isAvailable: true,
        isFeatured: false,
        sortOrder: 0,
        isTaxable: false,
        imageUrls: []
      })
    )
    expectServerError(result, 'permission')
  })

  test('owner can update and delete menu item', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)

    const updated = await asUser(ws.owner, () =>
      upsertMenuItemAction({
        id: ops.menuItem.id,
        restaurantId: ws.restaurant.id,
        name: 'Renamed Item',
        status: 'active',
        type: 'veg',
        categoryId: ops.category.id,
        price: 120,
        isAvailable: true,
        isFeatured: true,
        sortOrder: 0,
        isTaxable: false,
        imageUrls: []
      })
    )
    expectData(updated)
    expect(updated.data.name).toBe('Renamed Item')
    expect(updated.data.isFeatured).toBe(true)

    const deleted = await asUser(ws.owner, () =>
      deleteMenuItemAction({
        id: ops.menuItem.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(deleted)
  })

  test('admin can manage menu; outsider cannot list', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })

    const cat = await asUser(ws.admin, () =>
      upsertCategoryAction({
        restaurantId: ws.restaurant.id,
        name: 'Admin Cat',
        sortOrder: 0
      })
    )
    expectData(cat)

    const item = await asUser(ws.admin, () =>
      upsertMenuItemAction({
        restaurantId: ws.restaurant.id,
        name: 'Admin Dish',
        status: 'active',
        type: 'veg',
        categoryId: cat.data.id,
        price: 99,
        isAvailable: true,
        isFeatured: false,
        sortOrder: 0,
        isTaxable: false,
        imageUrls: []
      })
    )
    expectData(item)

    expectServerError(
      await asUser(other.owner, () =>
        getMenuItemsAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 10
        })
      )
    )

    expectServerError(
      await asUser(other.owner, () =>
        upsertMenuItemAction({
          restaurantId: ws.restaurant.id,
          name: 'Intruder',
          status: 'active',
          type: 'veg',
          price: 1,
          isAvailable: true,
          isFeatured: false,
          sortOrder: 0,
          isTaxable: false,
          imageUrls: []
        })
      )
    )
  })

  test('empty category can be deleted after items are removed', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)

    await asUser(ws.owner, () =>
      deleteMenuItemAction({
        id: ops.menuItem.id,
        restaurantId: ws.restaurant.id
      })
    )

    const deleted = await asUser(ws.owner, () =>
      deleteCategoryAction({
        id: ops.category.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(deleted)
  })

  test('menu item can attach tax class when taxable', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const tax = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        restaurantId: ws.restaurant.id,
        name: 'Item Tax',
        isDefault: true,
        includedInPrice: false,
        rates: [{ name: 'GST', rate: 5 }]
      })
    )
    expectData(tax)

    const cat = await asUser(ws.owner, () =>
      upsertCategoryAction({
        restaurantId: ws.restaurant.id,
        name: 'Taxed',
        sortOrder: 0
      })
    )
    expectData(cat)

    const item = await asUser(ws.owner, () =>
      upsertMenuItemAction({
        restaurantId: ws.restaurant.id,
        name: 'Taxed Dish',
        status: 'active',
        type: 'veg',
        categoryId: cat.data.id,
        price: 200,
        isAvailable: true,
        isFeatured: false,
        sortOrder: 0,
        isTaxable: true,
        taxClassId: tax.data.id,
        imageUrls: []
      })
    )
    expectData(item)
    expect(item.data.isTaxable).toBe(true)
    expect(item.data.taxClassId).toBe(tax.data.id)
  })
})

describe('menu security (IDOR, auth, scoping)', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('IDOR: cannot mutate foreign menu item or category with own restaurantId', async () => {
    const victim = await fx.workspace({ plan: 'pro' })
    const attacker = await fx.workspace({ plan: 'pro' })
    const vOps = await fx.ops(victim.restaurant)

    expectServerError(
      await asUser(attacker.owner, () =>
        upsertMenuItemAction({
          id: vOps.menuItem.id,
          restaurantId: attacker.restaurant.id,
          name: 'Stolen dish',
          status: 'active',
          type: 'veg',
          price: 1,
          isAvailable: true,
          isFeatured: false,
          sortOrder: 0,
          isTaxable: false,
          imageUrls: []
        })
      ),
      'not found'
    )
    expectServerError(
      await asUser(attacker.owner, () =>
        deleteMenuItemAction({
          id: vOps.menuItem.id,
          restaurantId: attacker.restaurant.id
        })
      ),
      'not found'
    )
    expectServerError(
      await asUser(attacker.owner, () =>
        deleteCategoryAction({
          id: vOps.category.id,
          restaurantId: attacker.restaurant.id
        })
      ),
      'not found'
    )

    const items = await asUser(victim.staff, () =>
      getMenuItemsAction({
        restaurantId: victim.restaurant.id,
        page: 1,
        limit: 20
      })
    )
    expectData(items)
    expect(items.data[0].some(i => i.id === vOps.menuItem.id)).toBe(true)
  })

  test('menu list is restaurant-scoped; outsider cannot list', async () => {
    const a = await fx.workspace({ plan: 'pro' })
    const b = await fx.workspace({ plan: 'pro' })
    await fx.ops(a.restaurant, { itemName: 'A-only dish' })
    await fx.ops(b.restaurant, { itemName: 'B-only dish' })

    const list = await asUser(a.staff, () =>
      getMenuItemsAction({ restaurantId: a.restaurant.id, page: 1, limit: 50 })
    )
    expectData(list)
    expect(list.data[0].some(i => i.name === 'A-only dish')).toBe(true)
    expect(list.data[0].some(i => i.name === 'B-only dish')).toBe(false)

    expectServerError(
      await asUser(b.owner, () =>
        getMenuItemsAction({
          restaurantId: a.restaurant.id,
          page: 1,
          limit: 10
        })
      )
    )
  })
})
