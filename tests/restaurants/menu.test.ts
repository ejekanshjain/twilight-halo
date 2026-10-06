import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import {
  deleteCategoryAction,
  getCategoriesAction,
  getCategoryOptionsAction,
  upsertCategoryAction
} from '~/app/(app)/actions/categories'
import {
  deleteMenuItemAction,
  getItemsFromImages,
  getMenuItemImagesAction,
  getMenuItemsAction,
  upsertMenuItemAction
} from '~/app/(app)/actions/menu'
import { upsertTaxClassAction } from '~/app/(app)/actions/tax-classes'
import { db } from '~/db'
import {
  fileUploadsTable,
  menuItemImagesTable,
  userMenuImportCountsTable
} from '~/db/schema'
import {
  MAX_FILE_SIZE_BYTES,
  MAX_MENU_IMPORT_IMAGES,
  MAX_MENU_IMPORTS_PER_DAY,
  MAX_MENU_ITEM_IMAGES
} from '~/lib/constants'
import { isR2Configured } from '~/lib/storage'
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  expectValidationError,
  Fixtures
} from '../helpers'

function fakeImage(name: string, type: string, sizeBytes: number) {
  return new File([new Uint8Array(sizeBytes)], name, { type })
}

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

  test('owner can update an existing category name and description', async () => {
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

    const updated = await asUser(ws.owner, () =>
      upsertCategoryAction({
        id: created.data.id,
        restaurantId: ws.restaurant.id,
        name: 'Small Plates',
        description: 'Shareable first courses',
        sortOrder: 2
      })
    )
    expectData(updated)
    expect(updated.data.id).toBe(created.data.id)
    expect(updated.data.name).toBe('Small Plates')
    expect(updated.data.description).toBe('Shareable first courses')
    expect(updated.data.sortOrder).toBe(2)

    const list = await asUser(ws.owner, () =>
      getCategoriesAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10
      })
    )
    expectData(list)
    const row = list.data[0].find(c => c.id === created.data.id)
    expect(row?.name).toBe('Small Plates')
    expect(row?.description).toBe('Shareable first courses')
  })

  test('anonymous cannot upsert a category', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asAnonymous(() =>
        upsertCategoryAction({
          restaurantId: ws.restaurant.id,
          name: 'Anon',
          sortOrder: 0
        })
      ),
      'Unauthorized'
    )
  })

  test('cannot delete a category that still has active menu items', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)

    expectServerError(
      await asUser(ws.owner, () =>
        deleteCategoryAction({
          id: ops.category.id,
          restaurantId: ws.restaurant.id
        })
      ),
      'active menu item'
    )

    const categories = await asUser(ws.owner, () =>
      getCategoriesAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20
      })
    )
    expectData(categories)
    expect(categories.data[0].some(c => c.id === ops.category.id)).toBe(true)

    const items = await asUser(ws.owner, () =>
      getMenuItemsAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10
      })
    )
    expectData(items)
    const item = items.data[0].find(i => i.id === ops.menuItem.id)
    expect(item).toBeTruthy()
    expect(item!.categoryId).toBe(ops.category.id)
  })

  test('deleting a category with several active items names the count', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)

    expectData(
      await asUser(ws.owner, () =>
        upsertMenuItemAction({
          restaurantId: ws.restaurant.id,
          name: 'Second Bowl',
          status: 'active',
          type: 'veg',
          categoryId: ops.category.id,
          price: '10',
          isAvailable: true,
          isFeatured: false,
          sortOrder: 1,
          isTaxable: false,
          imageUrls: []
        })
      )
    )

    expectServerError(
      await asUser(ws.owner, () =>
        deleteCategoryAction({
          id: ops.category.id,
          restaurantId: ws.restaurant.id
        })
      ),
      '2 active menu items'
    )
  })

  test('deleting a category unlinks non-active menu items via set null', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)

    const drafted = await asUser(ws.owner, () =>
      upsertMenuItemAction({
        id: ops.menuItem.id,
        restaurantId: ws.restaurant.id,
        name: ops.menuItem.name,
        status: 'draft',
        type: 'veg',
        categoryId: ops.category.id,
        price: ops.menuItem.price,
        isAvailable: true,
        isFeatured: false,
        sortOrder: 0,
        isTaxable: false,
        imageUrls: []
      })
    )
    expectData(drafted)

    const deleted = await asUser(ws.owner, () =>
      deleteCategoryAction({
        id: ops.category.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(deleted)
    expect(deleted.data.id).toBe(ops.category.id)

    const items = await asUser(ws.owner, () =>
      getMenuItemsAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10
      })
    )
    expectData(items)
    const item = items.data[0].find(i => i.id === ops.menuItem.id)
    expect(item).toBeTruthy()
    expect(item!.categoryId).toBeNull()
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
        name: 'Paneer Butter Masala',
        status: 'active',
        type: 'veg',
        categoryId: cat.data.id,
        price: '250',
        isAvailable: true,
        isFeatured: false,
        sortOrder: 0,
        isTaxable: false,
        imageUrls: []
      })
    )
    expectData(item)
    expect(item.data.name).toBe('Paneer Butter Masala')
    expect(Number(item.data.price)).toBe(250)

    const list = await asUser(ws.staff, () =>
      getMenuItemsAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10
      })
    )
    expectData(list)
    expect(list.data[0].some(i => i.name === 'Paneer Butter Masala')).toBe(true)

    const searched = await asUser(ws.staff, () =>
      getMenuItemsAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10,
        search: 'Paneer'
      })
    )
    expectData(searched)
    expect(searched.data[0].every(i => i.name.includes('Paneer'))).toBe(true)
    expect(searched.data[1]).toBe(1)
  })

  test('staff cannot create menu items', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)

    const result = await asUser(ws.staff, () =>
      upsertMenuItemAction({
        restaurantId: ws.restaurant.id,
        name: 'Nope',
        status: 'active',
        type: 'veg',
        categoryId: ops.category.id,
        price: '10',
        isAvailable: true,
        isFeatured: false,
        sortOrder: 0,
        isTaxable: false,
        imageUrls: []
      })
    )
    expectServerError(result, 'permission')
  })

  test('active menu item requires a category', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        upsertMenuItemAction({
          restaurantId: ws.restaurant.id,
          name: 'No Category Dish',
          status: 'active',
          type: 'veg',
          price: '10',
          isAvailable: true,
          isFeatured: false,
          sortOrder: 0,
          isTaxable: false,
          imageUrls: []
        })
      )
    )

    const draft = await asUser(ws.owner, () =>
      upsertMenuItemAction({
        restaurantId: ws.restaurant.id,
        name: 'Draft No Category',
        status: 'draft',
        type: 'veg',
        price: '10',
        isAvailable: true,
        isFeatured: false,
        sortOrder: 0,
        isTaxable: false,
        imageUrls: []
      })
    )
    expectData(draft)
    expect(draft.data.categoryId).toBeNull()
  })

  test('rejects prices that would overflow decimal(18,8)', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        upsertMenuItemAction({
          restaurantId: ws.restaurant.id,
          name: 'Astronomical',
          status: 'draft',
          type: 'veg',
          price: '10000000000',
          isAvailable: true,
          isFeatured: false,
          sortOrder: 0,
          isTaxable: false,
          imageUrls: []
        })
      )
    )
  })

  test('rejects compareAtPrice below price', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        upsertMenuItemAction({
          restaurantId: ws.restaurant.id,
          name: 'Bad Discount',
          status: 'draft',
          type: 'veg',
          price: '200',
          compareAtPrice: '150',
          isAvailable: true,
          isFeatured: false,
          sortOrder: 0,
          isTaxable: false,
          imageUrls: []
        })
      )
    )

    const ok = await asUser(ws.owner, () =>
      upsertMenuItemAction({
        restaurantId: ws.restaurant.id,
        name: 'Good Discount',
        status: 'draft',
        type: 'veg',
        price: '200',
        compareAtPrice: '250',
        isAvailable: true,
        isFeatured: false,
        sortOrder: 0,
        isTaxable: false,
        imageUrls: []
      })
    )
    expectData(ok)
    expect(Number(ok.data.compareAtPrice)).toBe(250)
  })

  test('editing a menu item keeps, replaces, and clears its compare-at price', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const fields = {
      restaurantId: ws.restaurant.id,
      name: 'Garlic Bread',
      status: 'draft' as const,
      type: 'veg' as const,
      price: '200',
      isAvailable: true,
      isFeatured: false,
      sortOrder: 0,
      isTaxable: false,
      imageUrls: [] as string[]
    }

    const created = await asUser(ws.owner, () =>
      upsertMenuItemAction({ ...fields, compareAtPrice: '250' })
    )
    expectData(created)
    expect(Number(created.data.compareAtPrice)).toBe(250)

    const kept = await asUser(ws.owner, () =>
      upsertMenuItemAction({
        ...fields,
        id: created.data.id,
        name: 'Herb Bread'
      })
    )
    expectData(kept)
    expect(kept.data.name).toBe('Herb Bread')
    expect(Number(kept.data.compareAtPrice)).toBe(250)

    const listed = await asUser(ws.owner, () =>
      getMenuItemsAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10
      })
    )
    expectData(listed)
    const keptRow = listed.data[0].find(item => item.id === created.data.id)
    expect(keptRow).toBeTruthy()
    expect(Number(keptRow!.compareAtPrice)).toBe(250)

    const replaced = await asUser(ws.owner, () =>
      upsertMenuItemAction({
        ...fields,
        id: created.data.id,
        compareAtPrice: '300'
      })
    )
    expectData(replaced)
    expect(Number(replaced.data.compareAtPrice)).toBe(300)

    const cleared = await asUser(ws.owner, () =>
      upsertMenuItemAction({
        ...fields,
        id: created.data.id,
        compareAtPrice: ''
      })
    )
    expectData(cleared)
    expect(cleared.data.compareAtPrice).toBeNull()

    const clearedList = await asUser(ws.owner, () =>
      getMenuItemsAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10
      })
    )
    expectData(clearedList)
    const clearedRow = clearedList.data[0].find(
      item => item.id === created.data.id
    )
    expect(clearedRow).toBeTruthy()
    expect(clearedRow!.compareAtPrice).toBeNull()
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
        price: '120',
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
        price: '99',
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
          categoryId: cat.data.id,
          price: '1',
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
        price: '200',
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
          categoryId: vOps.category.id,
          price: '1',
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
        upsertCategoryAction({
          id: vOps.category.id,
          restaurantId: attacker.restaurant.id,
          name: 'Hijacked category',
          description: 'should not stick',
          sortOrder: 0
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

    const categories = await asUser(victim.owner, () =>
      getCategoriesAction({
        restaurantId: victim.restaurant.id,
        page: 1,
        limit: 20
      })
    )
    expectData(categories)
    const victimCategory = categories.data[0].find(
      c => c.id === vOps.category.id
    )
    expect(victimCategory?.name).not.toBe('Hijacked category')
  })

  test('outsider cannot list categories', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await fx.ops(ws.restaurant)
    const outsider = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(outsider.owner, () =>
        getCategoriesAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 10
        })
      )
    )
    expectServerError(
      await asAnonymous(() =>
        getCategoriesAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 10
        })
      ),
      'Unauthorized'
    )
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

  test("category save rejects another restaurant's uploaded image key", async () => {
    const victim = await fx.workspace({ plan: 'pro' })
    const attacker = await fx.workspace({ plan: 'pro' })

    const [victimUpload] = await db
      .insert(fileUploadsTable)
      .values({
        key: `uploads/restaurants/${victim.restaurant.id}/logo.png`,
        originalName: 'logo.png',
        mimeType: 'image/png',
        size: 1024,
        isTemp: false,
        uploadedBy: victim.owner.id,
        restaurantId: victim.restaurant.id
      })
      .returning()
    if (!victimUpload) throw new Error('Failed to seed file upload')

    expectServerError(
      await asUser(attacker.owner, () =>
        upsertCategoryAction({
          restaurantId: attacker.restaurant.id,
          name: 'Stolen Image',
          imageUrl: victimUpload.key,
          sortOrder: 0
        })
      )
    )

    const categories = await asUser(attacker.owner, () =>
      getCategoriesAction({
        restaurantId: attacker.restaurant.id,
        page: 1,
        limit: 10
      })
    )
    expectData(categories)
    expect(categories.data[0]).toHaveLength(0)

    const stillThere = await db.query.fileUploadsTable.findFirst({
      where: eq(fileUploadsTable.key, victimUpload.key)
    })
    expect(stillThere).toBeTruthy()
  })

  test("menu item save rejects another restaurant's uploaded image key", async () => {
    const victim = await fx.workspace({ plan: 'pro' })
    const attacker = await fx.workspace({ plan: 'pro' })
    const aOps = await fx.ops(attacker.restaurant)

    const [victimUpload] = await db
      .insert(fileUploadsTable)
      .values({
        key: `uploads/restaurants/${victim.restaurant.id}/dish.png`,
        originalName: 'dish.png',
        mimeType: 'image/png',
        size: 1024,
        isTemp: false,
        uploadedBy: victim.owner.id,
        restaurantId: victim.restaurant.id
      })
      .returning()
    if (!victimUpload) throw new Error('Failed to seed file upload')

    expectServerError(
      await asUser(attacker.owner, () =>
        upsertMenuItemAction({
          id: aOps.menuItem.id,
          restaurantId: attacker.restaurant.id,
          name: aOps.menuItem.name,
          status: 'active',
          type: 'veg',
          categoryId: aOps.category.id,
          price: '1',
          isAvailable: true,
          isFeatured: false,
          sortOrder: 0,
          isTaxable: false,
          imageUrls: [victimUpload.key]
        })
      )
    )

    const images = await db
      .select()
      .from(menuItemImagesTable)
      .where(eq(menuItemImagesTable.menuItemId, aOps.menuItem.id))
    expect(images).toHaveLength(0)

    const stillThere = await db.query.fileUploadsTable.findFirst({
      where: eq(fileUploadsTable.key, victimUpload.key)
    })
    expect(stillThere).toBeTruthy()
  })

  test('own uploaded image key is accepted and confirmed', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const [upload] = await db
      .insert(fileUploadsTable)
      .values({
        key: `uploads/restaurants/${ws.restaurant.id}/logo.png`,
        originalName: 'logo.png',
        mimeType: 'image/png',
        size: 1024,
        isTemp: true,
        uploadedBy: ws.owner.id,
        restaurantId: ws.restaurant.id
      })
      .returning()
    if (!upload) throw new Error('Failed to seed file upload')

    const created = await asUser(ws.owner, () =>
      upsertCategoryAction({
        restaurantId: ws.restaurant.id,
        name: 'Own Image',
        imageUrl: upload.key,
        sortOrder: 0
      })
    )
    expectData(created)
    expect(created.data.imageUrl).toBe(upload.key)

    const confirmed = await db.query.fileUploadsTable.findFirst({
      where: eq(fileUploadsTable.key, upload.key)
    })
    expect(confirmed?.isTemp).toBe(false)
  })

  test('category save rejects an owned-looking key that was never uploaded', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(ws.owner, () =>
        upsertCategoryAction({
          restaurantId: ws.restaurant.id,
          name: 'Missing Upload',
          imageUrl: `uploads/restaurants/${ws.restaurant.id}/missing.png`,
          sortOrder: 0
        })
      ),
      'permission'
    )
  })

  test('category and menu item saves reject an external image URL', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const remote = 'https://evil.example/photo.jpg'

    expectValidationError(
      await asUser(ws.owner, () =>
        upsertCategoryAction({
          restaurantId: ws.restaurant.id,
          name: 'Remote Image',
          imageUrl: remote,
          sortOrder: 0
        })
      )
    )

    expectValidationError(
      await asUser(ws.owner, () =>
        upsertMenuItemAction({
          id: ops.menuItem.id,
          restaurantId: ws.restaurant.id,
          name: ops.menuItem.name,
          status: 'active',
          type: 'veg',
          categoryId: ops.category.id,
          price: '1',
          isAvailable: true,
          isFeatured: false,
          sortOrder: 0,
          isTaxable: false,
          imageUrls: [remote]
        })
      )
    )
  })

  test('category save accepts a data image URL when R2 is off', async () => {
    if (isR2Configured()) return

    const ws = await fx.workspace({ plan: 'pro' })
    const dataUrl = 'data:image/png;base64,abc'

    const created = await asUser(ws.owner, () =>
      upsertCategoryAction({
        restaurantId: ws.restaurant.id,
        name: 'Embedded Image',
        imageUrl: dataUrl,
        sortOrder: 0
      })
    )
    expectData(created)
    expect(created.data.imageUrl).toBe(dataUrl)
  })

  test("menu item save rejects another restaurant's category and tax class", async () => {
    const victim = await fx.workspace({ plan: 'pro' })
    const attacker = await fx.workspace({ plan: 'pro' })
    const vOps = await fx.ops(victim.restaurant)

    const attackerCategory = await asUser(attacker.owner, () =>
      upsertCategoryAction({
        restaurantId: attacker.restaurant.id,
        name: 'Attacker Mains',
        sortOrder: 0
      })
    )
    expectData(attackerCategory)

    const victimTaxClass = await asUser(victim.owner, () =>
      upsertTaxClassAction({
        restaurantId: victim.restaurant.id,
        name: 'Victim Tax',
        isDefault: false,
        includedInPrice: false,
        rates: [{ name: 'GST', rate: 18 }]
      })
    )
    expectData(victimTaxClass)

    const base = {
      restaurantId: attacker.restaurant.id,
      name: 'Cross-tenant dish',
      status: 'active' as const,
      type: 'veg' as const,
      price: '100',
      isAvailable: true,
      isFeatured: false,
      sortOrder: 0,
      imageUrls: []
    }

    expectServerError(
      await asUser(attacker.owner, () =>
        upsertMenuItemAction({
          ...base,
          isTaxable: false,
          categoryId: vOps.category.id
        })
      ),
      'category not found'
    )

    expectServerError(
      await asUser(attacker.owner, () =>
        upsertMenuItemAction({
          ...base,
          isTaxable: true,
          categoryId: attackerCategory.data.id,
          taxClassId: victimTaxClass.data.id
        })
      ),
      'tax class not found'
    )

    const items = await asUser(attacker.owner, () =>
      getMenuItemsAction({
        restaurantId: attacker.restaurant.id,
        page: 1,
        limit: 10
      })
    )
    expectData(items)
    expect(items.data[0]).toHaveLength(0)
  })
})

describe('menu options and images', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('member can load category options; outsider cannot', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const outsider = await fx.workspace({ plan: 'pro' })

    const options = await asUser(ws.staff, () =>
      getCategoryOptionsAction(ws.restaurant.id)
    )
    expectData(options)
    expect(options.data.some(c => c.id === ops.category.id)).toBe(true)

    expectServerError(
      await asUser(outsider.owner, () =>
        getCategoryOptionsAction(ws.restaurant.id)
      )
    )
    expectServerError(
      await asAnonymous(() => getCategoryOptionsAction(ws.restaurant.id)),
      'Unauthorized'
    )
  })

  test('member can list menu item images; IDOR and missing item fail', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const other = await fx.workspace({ plan: 'pro' })

    await db.insert(menuItemImagesTable).values([
      {
        menuItemId: ops.menuItem.id,
        url: 'data:image/png;base64,abc',
        sortOrder: 0
      },
      {
        menuItemId: ops.menuItem.id,
        url: 'https://cdn.example.com/item.jpg',
        sortOrder: 1
      }
    ])

    const images = await asUser(ws.staff, () =>
      getMenuItemImagesAction({
        menuItemId: ops.menuItem.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(images)
    expect(images.data).toHaveLength(2)
    expect(images.data[0]!.key).toBe('data:image/png;base64,abc')
    expect(images.data[0]!.resolvedUrl).toBeTruthy()

    // Foreign restaurantId + foreign item
    expectServerError(
      await asUser(other.owner, () =>
        getMenuItemImagesAction({
          menuItemId: ops.menuItem.id,
          restaurantId: other.restaurant.id
        })
      ),
      'not found'
    )

    expectServerError(
      await asUser(ws.owner, () =>
        getMenuItemImagesAction({
          menuItemId: 'menu_item_missing',
          restaurantId: ws.restaurant.id
        })
      ),
      'not found'
    )
  })
})

describe('getItemsFromImages', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('anonymous callers are rejected before any image is processed', async () => {
    const formData = new FormData()
    formData.append('images', fakeImage('menu.png', 'image/png', 100))

    expect(asAnonymous(() => getItemsFromImages(formData))).rejects.toThrow(
      'Unauthorized'
    )
  })

  test('rejects more than the maximum number of images', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const formData = new FormData()
    for (let i = 0; i < MAX_MENU_IMPORT_IMAGES + 1; i++) {
      formData.append('images', fakeImage(`menu-${i}.png`, 'image/png', 100))
    }

    expect(
      asUser(ws.owner, () => getItemsFromImages(formData))
    ).rejects.toThrow('at most')
  })

  test('rejects a disallowed MIME type', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const formData = new FormData()
    formData.append('images', fakeImage('menu.svg', 'image/svg+xml', 100))

    expect(
      asUser(ws.owner, () => getItemsFromImages(formData))
    ).rejects.toThrow('JPEG and PNG')
  })

  test('rejects an oversized image', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const formData = new FormData()
    formData.append(
      'images',
      fakeImage('menu.png', 'image/png', MAX_FILE_SIZE_BYTES + 1)
    )

    expect(
      asUser(ws.owner, () => getItemsFromImages(formData))
    ).rejects.toThrow('under 5MB')
  })

  test('returns an empty list when no images are provided', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const formData = new FormData()

    const result = await asUser(ws.owner, () => getItemsFromImages(formData))
    expect(result).toEqual([])

    const [count] = await db
      .select({ importCount: userMenuImportCountsTable.importCount })
      .from(userMenuImportCountsTable)
      .where(eq(userMenuImportCountsTable.userId, ws.owner.id))
    expect(count).toBeUndefined()
  })

  test('rejects a menu photo import once the user hits the daily cap', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await db.insert(userMenuImportCountsTable).values({
      userId: ws.owner.id,
      importCount: MAX_MENU_IMPORTS_PER_DAY,
      windowStartedAt: new Date()
    })
    const formData = new FormData()
    formData.append('country', 'US')
    formData.append('images', fakeImage('menu.png', 'image/png', 100))

    expect(
      asUser(ws.owner, () => getItemsFromImages(formData))
    ).rejects.toThrow('menu photo imports')
  })
})

describe('menu and category validation', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('empty and overlong names fail schema validation', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        upsertCategoryAction({
          restaurantId: ws.restaurant.id,
          name: '',
          sortOrder: 0
        })
      )
    )
    expectValidationError(
      await asUser(ws.owner, () =>
        upsertCategoryAction({
          restaurantId: ws.restaurant.id,
          name: 'x'.repeat(256),
          sortOrder: 0
        })
      )
    )
    expectValidationError(
      await asUser(ws.owner, () =>
        upsertMenuItemAction({
          restaurantId: ws.restaurant.id,
          name: '',
          status: 'active',
          type: 'veg',
          price: '10',
          isAvailable: true,
          isFeatured: false,
          sortOrder: 0,
          isTaxable: false,
          imageUrls: []
        })
      )
    )
  })

  test('more than MAX_MENU_ITEM_IMAGES image urls is rejected', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        upsertMenuItemAction({
          restaurantId: ws.restaurant.id,
          name: 'Too Many Photos',
          status: 'draft',
          type: 'veg',
          price: '10',
          isAvailable: true,
          isFeatured: false,
          sortOrder: 0,
          isTaxable: false,
          imageUrls: Array.from(
            { length: MAX_MENU_ITEM_IMAGES + 1 },
            (_, i) => `https://cdn.example.com/img-${i}.jpg`
          )
        })
      )
    )
  })

  test('duplicate category name in the same restaurant is rejected', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectData(
      await asUser(ws.owner, () =>
        upsertCategoryAction({
          restaurantId: ws.restaurant.id,
          name: 'Starters',
          sortOrder: 0
        })
      )
    )
    expectServerError(
      await asUser(ws.owner, () =>
        upsertCategoryAction({
          restaurantId: ws.restaurant.id,
          name: 'Starters',
          sortOrder: 1
        })
      ),
      'name already exists'
    )
  })

  test('delete non-existent category or menu item fails cleanly', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(ws.owner, () =>
        deleteCategoryAction({
          id: 'menu_category_missing',
          restaurantId: ws.restaurant.id
        })
      ),
      'not found'
    )
    expectServerError(
      await asUser(ws.owner, () =>
        deleteMenuItemAction({
          id: 'menu_item_missing',
          restaurantId: ws.restaurant.id
        })
      ),
      'not found'
    )
  })

  test('new menu item cannot attach an inactive tax class', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const tax = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        restaurantId: ws.restaurant.id,
        name: 'Retired VAT',
        isDefault: false,
        includedInPrice: false,
        isActive: false,
        rates: [{ name: 'VAT', rate: 5 }]
      })
    )
    expectData(tax)

    const cat = await asUser(ws.owner, () =>
      upsertCategoryAction({
        restaurantId: ws.restaurant.id,
        name: 'Tax Trap',
        sortOrder: 0
      })
    )
    expectData(cat)

    expectServerError(
      await asUser(ws.owner, () =>
        upsertMenuItemAction({
          restaurantId: ws.restaurant.id,
          name: 'Should Fail',
          status: 'active',
          type: 'veg',
          categoryId: cat.data.id,
          price: '50',
          isAvailable: true,
          isFeatured: false,
          sortOrder: 0,
          isTaxable: true,
          taxClassId: tax.data.id,
          imageUrls: []
        })
      ),
      'inactive'
    )
  })

  test('category list search treats % as a literal character', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectData(
      await asUser(ws.owner, () =>
        upsertCategoryAction({
          restaurantId: ws.restaurant.id,
          name: '50% Off Deals',
          sortOrder: 0
        })
      )
    )
    expectData(
      await asUser(ws.owner, () =>
        upsertCategoryAction({
          restaurantId: ws.restaurant.id,
          name: 'Mains',
          sortOrder: 1
        })
      )
    )

    const result = await asUser(ws.staff, () =>
      getCategoriesAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20,
        search: '%'
      })
    )
    expectData(result)
    expect(result.data[0].every(c => c.name.includes('%'))).toBe(true)
    expect(result.data[0].some(c => c.name === 'Mains')).toBe(false)
  })
})
