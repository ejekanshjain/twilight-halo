import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import {
  deleteAddOnGroupAction,
  getMenuItemAddOnGroupsAction,
  upsertAddOnGroupAction
} from '~/app/(app)/actions/add-ons'
import { db } from '~/db'
import { cartItemAddOnsTable, cartItemsTable, cartsTable } from '~/db/schema'
import { MAX_ADD_ON_GROUPS_PER_ITEM } from '~/lib/constants'
import {
  asUser,
  expectData,
  expectMoney,
  expectServerError,
  expectValidationError,
  Fixtures
} from '../helpers'

describe('menu item add-on groups', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('owner can create a group with options and read it back in order', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)

    const created = await asUser(ws.owner, () =>
      upsertAddOnGroupAction({
        restaurantId: ws.restaurant.id,
        menuItemId: ops.menuItem.id,
        name: 'Size',
        isRequired: true,
        minSelections: 1,
        maxSelections: 1,
        sortOrder: 0,
        addOns: [
          { name: 'Regular', price: '0', isAvailable: true },
          { name: 'Large', price: '40.00', isAvailable: true }
        ]
      })
    )
    expectData(created)
    expect(created.data.addOns.map(a => a.name)).toEqual(['Regular', 'Large'])

    const read = await asUser(ws.owner, () =>
      getMenuItemAddOnGroupsAction({
        restaurantId: ws.restaurant.id,
        menuItemId: ops.menuItem.id
      })
    )
    expectData(read)
    expect(read.data.item.name).toBe(ops.menuItem.name)
    expect(read.data.groups).toHaveLength(1)
    expect(read.data.groups[0]!.isRequired).toBe(true)
    expect(read.data.groups[0]!.maxSelections).toBe(1)
    expectMoney(read.data.groups[0]!.addOns[0]!.price, '0.00', 2)
    expectMoney(read.data.groups[0]!.addOns[1]!.price, '40.00', 2)
  })

  test('updating a group keeps existing option ids, drops removed ones, adds new ones', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const [group] = await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Toppings',
        options: [
          { name: 'Olives', price: '10.00' },
          { name: 'Corn', price: '10.00' }
        ]
      }
    ])
    const olives = group!.options[0]!

    // A cart line references Olives; the id must survive the edit.
    const [cart] = await db
      .insert(cartsTable)
      .values({ restaurantId: ws.restaurant.id, tableId: ops.table.id })
      .returning()
    const [cartItem] = await db
      .insert(cartItemsTable)
      .values({ cartId: cart!.id, menuItemId: ops.menuItem.id, quantity: 1 })
      .returning()
    await db
      .insert(cartItemAddOnsTable)
      .values({ cartItemId: cartItem!.id, addOnId: olives.id })

    const updated = await asUser(ws.admin, () =>
      upsertAddOnGroupAction({
        id: group!.id,
        restaurantId: ws.restaurant.id,
        menuItemId: ops.menuItem.id,
        name: 'Extra Toppings',
        isRequired: false,
        minSelections: 0,
        maxSelections: 2,
        sortOrder: 1,
        addOns: [
          {
            id: olives.id,
            name: 'Black olives',
            price: '12.00',
            isAvailable: false
          },
          { name: 'Jalapeños', price: '15.00', isAvailable: true }
        ]
      })
    )
    expectData(updated)
    expect(updated.data.name).toBe('Extra Toppings')

    const names = updated.data.addOns.map(a => a.name).sort()
    expect(names).toEqual(['Black olives', 'Jalapeños'])
    const renamed = updated.data.addOns.find(a => a.id === olives.id)
    expect(renamed?.name).toBe('Black olives')
    expect(renamed?.isAvailable).toBe(false)

    const cartAddOns = await db.query.cartItemAddOnsTable.findMany({
      where: eq(cartItemAddOnsTable.cartItemId, cartItem!.id)
    })
    expect(cartAddOns.map(a => a.addOnId)).toEqual([olives.id])
  })

  test('an option id from another group is rejected', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const [size, spice] = await fx.addOnGroups(ops.menuItem.id, [
      { name: 'Size', options: [{ name: 'Large', price: '10.00' }] },
      { name: 'Spice', options: [{ name: 'Hot', price: '0' }] }
    ])

    expectServerError(
      await asUser(ws.owner, () =>
        upsertAddOnGroupAction({
          id: size!.id,
          restaurantId: ws.restaurant.id,
          menuItemId: ops.menuItem.id,
          name: 'Size',
          isRequired: false,
          minSelections: 0,
          maxSelections: null,
          sortOrder: 0,
          addOns: [
            {
              id: spice!.options[0]!.id,
              name: 'Stolen',
              price: '1.00',
              isAvailable: true
            }
          ]
        })
      )
    )
  })

  test('staff cannot manage add-ons but can read them', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)

    expectServerError(
      await asUser(ws.staff, () =>
        upsertAddOnGroupAction({
          restaurantId: ws.restaurant.id,
          menuItemId: ops.menuItem.id,
          name: 'Size',
          isRequired: false,
          minSelections: 0,
          maxSelections: null,
          sortOrder: 0,
          addOns: [{ name: 'Large', price: '10.00', isAvailable: true }]
        })
      )
    )

    const read = await asUser(ws.staff, () =>
      getMenuItemAddOnGroupsAction({
        restaurantId: ws.restaurant.id,
        menuItemId: ops.menuItem.id
      })
    )
    expectData(read)
    expect(read.data.groups).toEqual([])
  })

  test('a menu item from another restaurant is not found', async () => {
    const a = await fx.workspace({ plan: 'pro' })
    const b = await fx.workspace({ plan: 'pro' })
    const opsB = await fx.ops(b.restaurant)

    expectServerError(
      await asUser(a.owner, () =>
        upsertAddOnGroupAction({
          restaurantId: a.restaurant.id,
          menuItemId: opsB.menuItem.id,
          name: 'Size',
          isRequired: false,
          minSelections: 0,
          maxSelections: null,
          sortOrder: 0,
          addOns: [{ name: 'Large', price: '10.00', isAvailable: true }]
        })
      )
    )
  })

  test('option prices must fit the restaurant currency', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)

    expectServerError(
      await asUser(ws.owner, () =>
        upsertAddOnGroupAction({
          restaurantId: ws.restaurant.id,
          menuItemId: ops.menuItem.id,
          name: 'Size',
          isRequired: false,
          minSelections: 0,
          maxSelections: null,
          sortOrder: 0,
          addOns: [{ name: 'Large', price: '10.005', isAvailable: true }]
        })
      )
    )
  })

  test('selection bounds are validated', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const base = {
      restaurantId: ws.restaurant.id,
      menuItemId: ops.menuItem.id,
      name: 'Size',
      isRequired: false,
      sortOrder: 0,
      addOns: [{ name: 'Large', price: '10.00', isAvailable: true }]
    }

    expectValidationError(
      await asUser(ws.owner, () =>
        upsertAddOnGroupAction({ ...base, minSelections: 2, maxSelections: 1 })
      )
    )
    expectValidationError(
      await asUser(ws.owner, () =>
        upsertAddOnGroupAction({
          ...base,
          minSelections: 2,
          maxSelections: null
        })
      )
    )
    expectValidationError(
      await asUser(ws.owner, () =>
        upsertAddOnGroupAction({
          ...base,
          minSelections: 0,
          maxSelections: null,
          addOns: []
        })
      )
    )
  })

  test('a menu item cannot exceed the group limit', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    await fx.addOnGroups(
      ops.menuItem.id,
      Array.from({ length: MAX_ADD_ON_GROUPS_PER_ITEM }, (_, i) => ({
        name: `Group ${i}`,
        options: [{ name: 'Option', price: '1.00' }]
      }))
    )

    expectServerError(
      await asUser(ws.owner, () =>
        upsertAddOnGroupAction({
          restaurantId: ws.restaurant.id,
          menuItemId: ops.menuItem.id,
          name: 'One too many',
          isRequired: false,
          minSelections: 0,
          maxSelections: null,
          sortOrder: 0,
          addOns: [{ name: 'Option', price: '1.00', isAvailable: true }]
        })
      )
    )
  })

  test('owner can delete a group and its options', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const [group] = await fx.addOnGroups(ops.menuItem.id, [
      { name: 'Size', options: [{ name: 'Large', price: '10.00' }] }
    ])

    expectData(
      await asUser(ws.owner, () =>
        deleteAddOnGroupAction({
          restaurantId: ws.restaurant.id,
          groupId: group!.id
        })
      )
    )

    const read = await asUser(ws.owner, () =>
      getMenuItemAddOnGroupsAction({
        restaurantId: ws.restaurant.id,
        menuItemId: ops.menuItem.id
      })
    )
    expectData(read)
    expect(read.data.groups).toEqual([])

    // Deleting a group that belongs to another restaurant fails.
    const other = await fx.workspace({ plan: 'pro' })
    const otherOps = await fx.ops(other.restaurant)
    const [otherGroup] = await fx.addOnGroups(otherOps.menuItem.id, [
      { name: 'Size', options: [{ name: 'Large', price: '10.00' }] }
    ])
    expectServerError(
      await asUser(ws.owner, () =>
        deleteAddOnGroupAction({
          restaurantId: ws.restaurant.id,
          groupId: otherGroup!.id
        })
      )
    )
  })
})
