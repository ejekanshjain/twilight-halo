import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { getMenuItemsAction } from '~/app/(app)/actions/menu'
import {
  createRestaurantAction,
  deleteRestaurantAction,
  getRestaurantById as getRestaurantByIdAction,
  getRestaurants,
  getRestaurantSettingsAction,
  updateRestaurantSettingsAction,
  updateRestaurantThemeAction
} from '~/app/(app)/actions/restaurants'
import { getTablesAction } from '~/app/(app)/actions/tables'
import { getTaxClassOptionsAction } from '~/app/(app)/actions/tax-classes'
import { db } from '~/db'
import {
  cartsTable,
  feedbacksTable,
  fileUploadsTable,
  invoicesTable,
  menuCategoriesTable,
  menuItemsTable,
  orderReviewsTable,
  paymentRefundsTable,
  paymentsTable,
  restaurantsTable,
  restaurantTableSessionsTable,
  restaurantTablesTable,
  restaurantUsersTable,
  salesOrderItemsTable,
  salesOrdersTable,
  subscriptionsTable,
  supportTicketsTable,
  taxClassesTable,
  userTrialCountsTable
} from '~/db/schema'
import { MAX_TRIALS_PER_USER } from '~/lib/constants'
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  expectValidationError,
  Fixtures,
  getRestaurantById,
  restaurantSettingsInput
} from '../helpers'

describe('restaurant lifecycle', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('authenticated user can create a restaurant and becomes owner', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const slug = `new-rest-${Date.now().toString(36)}`

    const created = await asUser(ws.owner, () =>
      createRestaurantAction({
        name: 'Brand New Cafe',
        slug,
        phone: '9876543210',
        email: 'new@example.com',
        addressLine1: '1 Main St',
        addressLine2: '',
        city: 'Mumbai',
        state: 'MH',
        postalCode: '400001',
        country: 'IN',
        timezone: 'Asia/Kolkata',
        gstin: '27AABCU9603R1ZM',
        pan: 'AABCU9603R',
        billingEmail: '',
        numberOfTables: 3,
        menuItems: [
          {
            name: 'Chai',
            type: 'veg',
            category: { name: 'Drinks' },
            price: '30'
          }
        ]
      })
    )
    expectData<NonNullable<(typeof created)['data']>>(created)
    expect(created.data.id).toBeTruthy()
    expect(created.data.slug).toBe(slug)
    fx.trackRestaurant(created.data.id)

    const settings = await asUser(ws.owner, () =>
      getRestaurantSettingsAction(created.data.id)
    )
    expectData(settings)
    expect(settings.data.restaurant.slug).toBe(slug)
    expect(settings.data.restaurant.isOwner).toBe(true)
  })

  test('billing email is stored on create and editable from settings', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const slug = `billing-rest-${Date.now().toString(36)}`

    const created = await asUser(ws.owner, () =>
      createRestaurantAction({
        name: 'Billing Cafe',
        slug,
        phone: '9876543210',
        email: 'hello@example.com',
        addressLine1: '1 Main St',
        addressLine2: '',
        city: 'Mumbai',
        state: 'MH',
        postalCode: '400001',
        country: 'IN',
        timezone: 'Asia/Kolkata',
        gstin: '27AABCU9603R1ZM',
        pan: 'AABCU9603R',
        billingEmail: 'Accounts@Example.com',
        numberOfTables: 1,
        menuItems: []
      })
    )
    expectData<NonNullable<(typeof created)['data']>>(created)
    fx.trackRestaurant(created.data.id)

    const afterCreate = await asUser(ws.owner, () =>
      getRestaurantSettingsAction(created.data.id)
    )
    expectData(afterCreate)
    expect(afterCreate.data.restaurant.billingEmail).toBe(
      'accounts@example.com'
    )

    // The fixture workspace carries a plan, which settings updates require.
    const updated = await asUser(ws.owner, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, {
          billingEmail: 'finance@example.com'
        })
      )
    )
    expectData(updated)

    const afterUpdate = await asUser(ws.owner, () =>
      getRestaurantSettingsAction(ws.restaurant.id)
    )
    expectData(afterUpdate)
    expect(afterUpdate.data.restaurant.billingEmail).toBe('finance@example.com')

    // Clearing the field stores no address rather than an empty string.
    expectData(
      await asUser(ws.owner, () =>
        updateRestaurantSettingsAction(
          restaurantSettingsInput(ws.restaurant, { billingEmail: '' })
        )
      )
    )
    const [row] = await db
      .select({ billingEmail: restaurantsTable.billingEmail })
      .from(restaurantsTable)
      .where(eq(restaurantsTable.id, ws.restaurant.id))
    expect(row?.billingEmail).toBeNull()
  })

  test('creation commits the trial plan together with the restaurant', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await fx.updatePlan(ws.plan.id, { trial: true })
    const slug = `trial-rest-${Date.now().toString(36)}`

    const created = await asUser(ws.owner, () =>
      createRestaurantAction({
        name: 'Trial Cafe',
        slug,
        phone: '9876543210',
        email: 'trial@example.com',
        addressLine1: '1 Main St',
        city: 'Mumbai',
        state: 'MH',
        postalCode: '400001',
        country: 'IN',
        timezone: 'Asia/Kolkata',
        gstin: '27AABCU9603R1ZM',
        pan: 'AABCU9603R',
        numberOfTables: 1
      })
    )
    expectData<NonNullable<(typeof created)['data']>>(created)
    fx.trackRestaurant(created.data.id)

    const subscriptions = await db
      .select({ planId: subscriptionsTable.planId })
      .from(subscriptionsTable)
      .where(eq(subscriptionsTable.restaurantId, created.data.id))
    expect(subscriptions).toHaveLength(1)
    expect(subscriptions[0]?.planId).toBe(ws.plan.id)

    const [trialCount] = await db
      .select({ trialCount: userTrialCountsTable.trialCount })
      .from(userTrialCountsTable)
      .where(eq(userTrialCountsTable.userId, ws.owner.id))
    expect(trialCount?.trialCount).toBe(1)
  })

  test('a second restaurant for the same owner increments the trial count', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await fx.updatePlan(ws.plan.id, { trial: true })
    const stamp = Date.now().toString(36)

    const first = await asUser(ws.owner, () =>
      createRestaurantAction({
        name: 'First Trial Cafe',
        slug: `trial-a-${stamp}`,
        phone: '9876543210',
        email: 'first-trial@example.com',
        addressLine1: '1 Main St',
        city: 'Mumbai',
        state: 'MH',
        postalCode: '400001',
        country: 'IN',
        timezone: 'Asia/Kolkata',
        gstin: '27AABCU9603R1ZM',
        pan: 'AABCU9603R',
        numberOfTables: 1
      })
    )
    expectData<NonNullable<(typeof first)['data']>>(first)
    fx.trackRestaurant(first.data.id)

    const second = await asUser(ws.owner, () =>
      createRestaurantAction({
        name: 'Second Trial Cafe',
        slug: `trial-b-${stamp}`,
        phone: '9876543210',
        email: 'second-trial@example.com',
        addressLine1: '1 Main St',
        city: 'Mumbai',
        state: 'MH',
        postalCode: '400001',
        country: 'IN',
        timezone: 'Asia/Kolkata',
        gstin: '27AABCU9603R1ZM',
        pan: 'AABCU9603R',
        numberOfTables: 1
      })
    )
    expectData<NonNullable<(typeof second)['data']>>(second)
    fx.trackRestaurant(second.data.id)

    const secondSubscriptions = await db
      .select({ planId: subscriptionsTable.planId })
      .from(subscriptionsTable)
      .where(eq(subscriptionsTable.restaurantId, second.data.id))
    expect(secondSubscriptions).toHaveLength(1)
    expect(secondSubscriptions[0]?.planId).toBe(ws.plan.id)

    const [trialCount] = await db
      .select({ trialCount: userTrialCountsTable.trialCount })
      .from(userTrialCountsTable)
      .where(eq(userTrialCountsTable.userId, ws.owner.id))
    expect(trialCount?.trialCount).toBe(2)
  })

  test('creation skips the trial once the owner is at the trial cap', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await fx.updatePlan(ws.plan.id, { trial: true })
    await db.insert(userTrialCountsTable).values({
      userId: ws.owner.id,
      trialCount: MAX_TRIALS_PER_USER
    })
    const slug = `trial-cap-${Date.now().toString(36)}`

    const created = await asUser(ws.owner, () =>
      createRestaurantAction({
        name: 'Capped Cafe',
        slug,
        phone: '9876543210',
        email: 'capped@example.com',
        addressLine1: '1 Main St',
        city: 'Mumbai',
        state: 'MH',
        postalCode: '400001',
        country: 'IN',
        timezone: 'Asia/Kolkata',
        gstin: '27AABCU9603R1ZM',
        pan: 'AABCU9603R',
        numberOfTables: 1
      })
    )
    expectData<NonNullable<(typeof created)['data']>>(created)
    fx.trackRestaurant(created.data.id)

    const subscriptions = await db
      .select({ id: subscriptionsTable.id })
      .from(subscriptionsTable)
      .where(eq(subscriptionsTable.restaurantId, created.data.id))
    expect(subscriptions).toHaveLength(0)

    const [trialCount] = await db
      .select({ trialCount: userTrialCountsTable.trialCount })
      .from(userTrialCountsTable)
      .where(eq(userTrialCountsTable.userId, ws.owner.id))
    expect(trialCount?.trialCount).toBe(MAX_TRIALS_PER_USER)
  })

  test('duplicate slug is rejected', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const result = await asUser(ws.owner, () =>
      createRestaurantAction({
        name: 'Dup',
        slug: ws.restaurant.slug,
        phone: '9876543210',
        email: 'dup@example.com',
        addressLine1: '1 St',
        city: 'Mumbai',
        state: 'MH',
        postalCode: '400001',
        country: 'IN',
        timezone: 'Asia/Kolkata',
        gstin: '27AABCU9603R1ZM',
        pan: 'AABCU9603R',
        numberOfTables: 1
      })
    )
    // createRestaurant catches errors and returns null
    expect(result?.data ?? null).toBeNull()
  })

  test('only owner can delete restaurant', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        deleteRestaurantAction({
          restaurantId: ws.restaurant.id,
          confirmation: 'delete' as 'DELETE'
        })
      )
    )

    expectServerError(
      await asUser(ws.admin, () =>
        deleteRestaurantAction({
          restaurantId: ws.restaurant.id,
          confirmation: 'DELETE'
        })
      )
    )

    expectServerError(
      await asUser(ws.staff, () =>
        deleteRestaurantAction({
          restaurantId: ws.restaurant.id,
          confirmation: 'DELETE'
        })
      )
    )

    const deleted = await asUser(ws.owner, () =>
      deleteRestaurantAction({
        restaurantId: ws.restaurant.id,
        confirmation: 'DELETE'
      })
    )
    expect(deleted?.serverError).toBeUndefined()
    fx.untrackRestaurant(ws.restaurant.id)

    const remaining = await asUser(ws.owner, () => getRestaurants())
    expect(remaining?.serverError).toBeUndefined()
    expect(
      remaining?.data?.some(restaurant => restaurant.id === ws.restaurant.id)
    ).toBe(false)
  })

  test('anonymous cannot create a restaurant', async () => {
    const result = await asAnonymous(() =>
      createRestaurantAction({
        name: 'Anon Cafe',
        slug: `anon-${Date.now().toString(36)}`,
        phone: '9876543210',
        email: 'anon@example.com',
        addressLine1: '1 St',
        city: 'Mumbai',
        state: 'MH',
        postalCode: '400001',
        country: 'IN',
        timezone: 'Asia/Kolkata',
        gstin: '27AABCU9603R1ZM',
        pan: 'AABCU9603R',
        numberOfTables: 1
      })
    )
    expectServerError(result, 'Unauthorized')
  })

  test('create restaurant transaction seeds tables, menu, and India tax classes', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const slug = `seeded-${Date.now().toString(36)}`

    const created = await asUser(ws.owner, () =>
      createRestaurantAction({
        name: 'Seeded Kitchen',
        slug,
        phone: '9876543210',
        email: 'seeded@example.com',
        addressLine1: '9 Market Rd',
        addressLine2: '',
        city: 'Mumbai',
        state: 'MH',
        postalCode: '400001',
        country: 'IN',
        timezone: 'Asia/Kolkata',
        gstin: '27AABCU9603R1ZM',
        pan: 'AABCU9603R',
        billingEmail: '',
        numberOfTables: 4,
        menuItems: [
          {
            name: 'Idli',
            type: 'veg',
            category: { name: 'Breakfast' },
            price: '40'
          },
          {
            name: 'Dosa',
            type: 'veg',
            category: { name: 'Breakfast' },
            price: '60'
          },
          {
            name: 'Coffee',
            type: 'veg',
            category: { name: 'Drinks' },
            price: '25'
          }
        ]
      })
    )
    expectData<NonNullable<(typeof created)['data']>>(created)
    fx.trackRestaurant(created.data.id)

    const tables = await asUser(ws.owner, () =>
      getTablesAction({
        restaurantId: created.data.id,
        page: 1,
        limit: 20
      })
    )
    expectData(tables)
    expect(tables.data[1]).toBe(4)

    const menu = await asUser(ws.owner, () =>
      getMenuItemsAction({
        restaurantId: created.data.id,
        page: 1,
        limit: 20
      })
    )
    expectData(menu)
    expect(menu.data[1]).toBe(3)
    expect(menu.data[0].every(i => i.isTaxable)).toBe(true)

    const taxOptions = await asUser(ws.owner, () =>
      getTaxClassOptionsAction(created.data.id)
    )
    expectData(taxOptions)
    expect(taxOptions.data.length).toBeGreaterThan(0)
  })

  test('deleting a restaurant cascades every financial/operational record and unlinks its uploads', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const order = await fx.seedOrder(ws.restaurant, { menuItem: ops.menuItem })

    const [fileUpload] = await db
      .insert(fileUploadsTable)
      .values({
        key: `uploads/restaurants/${ws.restaurant.id}/logo.png`,
        originalName: 'logo.png',
        mimeType: 'image/png',
        size: 1024,
        isTemp: false,
        uploadedBy: ws.owner.id,
        restaurantId: ws.restaurant.id
      })
      .returning()
    if (!fileUpload) throw new Error('Failed to seed file upload')

    const [invoice] = await db
      .insert(invoicesTable)
      .values({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id,
        tableId: ops.table.id,
        customerName: 'Test Guest',
        restaurantName: ws.restaurant.name,
        restaurantAddressLine1: ws.restaurant.addressLine1,
        restaurantCity: ws.restaurant.city,
        restaurantPostalCode: ws.restaurant.postalCode,
        restaurantCountry: ws.restaurant.country,
        currencyCode: ws.restaurant.currencyCode,
        total: order.total,
        amountPaid: order.total
      })
      .returning()
    if (!invoice) throw new Error('Failed to seed invoice')

    const [payment] = await db
      .insert(paymentsTable)
      .values({
        restaurantId: ws.restaurant.id,
        invoiceId: invoice.id,
        method: 'cash',
        currencyCode: ws.restaurant.currencyCode,
        amount: order.total
      })
      .returning()
    if (!payment) throw new Error('Failed to seed payment')

    await db.insert(paymentRefundsTable).values({
      paymentId: payment.id,
      method: 'cash',
      currencyCode: ws.restaurant.currencyCode,
      amount: '10.00',
      reason: 'Test refund'
    })

    await db.insert(feedbacksTable).values({
      userId: ws.owner.id,
      restaurantId: ws.restaurant.id,
      rating: 5,
      comment: 'Great!'
    })

    await db.insert(orderReviewsTable).values({
      salesOrderId: order.id,
      restaurantId: ws.restaurant.id,
      rating: 5
    })

    const [taxClass] = await db
      .insert(taxClassesTable)
      .values({ restaurantId: ws.restaurant.id, name: 'GST 5%' })
      .returning()
    if (!taxClass) throw new Error('Failed to seed tax class')

    await db
      .update(menuItemsTable)
      .set({ isTaxable: true, taxClassId: taxClass.id })
      .where(eq(menuItemsTable.id, ops.menuItem.id))
    await db
      .update(salesOrderItemsTable)
      .set({ isTaxable: true, taxClassId: taxClass.id })
      .where(eq(salesOrderItemsTable.salesOrderId, order.id))

    const [cart] = await db
      .insert(cartsTable)
      .values({ restaurantId: ws.restaurant.id, tableId: ops.table.id })
      .returning()
    if (!cart) throw new Error('Failed to seed cart')

    const [ticket] = await db
      .insert(supportTicketsTable)
      .values({
        restaurantId: ws.restaurant.id,
        userId: ws.owner.id,
        subject: 'Support ticket for this restaurant'
      })
      .returning()
    if (!ticket) throw new Error('Failed to seed support ticket')

    const deleted = await asUser(ws.owner, () =>
      deleteRestaurantAction({
        restaurantId: ws.restaurant.id,
        confirmation: 'DELETE'
      })
    )
    expect(deleted?.serverError).toBeUndefined()
    fx.untrackRestaurant(ws.restaurant.id)

    expect(await getRestaurantById(ws.restaurant.id)).toBeUndefined()

    expect(
      await db
        .select({ id: subscriptionsTable.id })
        .from(subscriptionsTable)
        .where(eq(subscriptionsTable.restaurantId, ws.restaurant.id))
    ).toHaveLength(0)
    expect(
      await db
        .select({ id: restaurantUsersTable.id })
        .from(restaurantUsersTable)
        .where(eq(restaurantUsersTable.restaurantId, ws.restaurant.id))
    ).toHaveLength(0)
    expect(
      await db
        .select({ id: restaurantTablesTable.id })
        .from(restaurantTablesTable)
        .where(eq(restaurantTablesTable.restaurantId, ws.restaurant.id))
    ).toHaveLength(0)
    expect(
      await db
        .select({ id: restaurantTableSessionsTable.id })
        .from(restaurantTableSessionsTable)
        .where(eq(restaurantTableSessionsTable.restaurantId, ws.restaurant.id))
    ).toHaveLength(0)
    expect(
      await db
        .select({ id: menuCategoriesTable.id })
        .from(menuCategoriesTable)
        .where(eq(menuCategoriesTable.restaurantId, ws.restaurant.id))
    ).toHaveLength(0)
    expect(
      await db
        .select({ id: menuItemsTable.id })
        .from(menuItemsTable)
        .where(eq(menuItemsTable.restaurantId, ws.restaurant.id))
    ).toHaveLength(0)
    expect(
      await db
        .select({ id: salesOrdersTable.id })
        .from(salesOrdersTable)
        .where(eq(salesOrdersTable.restaurantId, ws.restaurant.id))
    ).toHaveLength(0)
    expect(
      await db
        .select({ id: invoicesTable.id })
        .from(invoicesTable)
        .where(eq(invoicesTable.restaurantId, ws.restaurant.id))
    ).toHaveLength(0)
    expect(
      await db
        .select({ id: paymentsTable.id })
        .from(paymentsTable)
        .where(eq(paymentsTable.restaurantId, ws.restaurant.id))
    ).toHaveLength(0)
    expect(
      await db
        .select({ id: feedbacksTable.id })
        .from(feedbacksTable)
        .where(eq(feedbacksTable.restaurantId, ws.restaurant.id))
    ).toHaveLength(0)
    expect(
      await db
        .select({ id: orderReviewsTable.id })
        .from(orderReviewsTable)
        .where(eq(orderReviewsTable.restaurantId, ws.restaurant.id))
    ).toHaveLength(0)

    expect(
      await db
        .select({ id: taxClassesTable.id })
        .from(taxClassesTable)
        .where(eq(taxClassesTable.restaurantId, ws.restaurant.id))
    ).toHaveLength(0)
    expect(
      await db
        .select({ id: cartsTable.id })
        .from(cartsTable)
        .where(eq(cartsTable.restaurantId, ws.restaurant.id))
    ).toHaveLength(0)

    const orphanedOrderItems = await db
      .select({ id: salesOrderItemsTable.id })
      .from(salesOrderItemsTable)
      .where(eq(salesOrderItemsTable.salesOrderId, order.id))
    expect(orphanedOrderItems).toHaveLength(0)

    const orphanedRefunds = await db
      .select({ id: paymentRefundsTable.id })
      .from(paymentRefundsTable)
      .where(eq(paymentRefundsTable.paymentId, payment.id))
    expect(orphanedRefunds).toHaveLength(0)

    const [upload] = await db
      .select()
      .from(fileUploadsTable)
      .where(eq(fileUploadsTable.id, fileUpload.id))
    expect(upload).toBeDefined()
    expect(upload!.isTemp).toBe(true)
    expect(upload!.restaurantId).toBeNull()

    // Support history outlives the restaurant: the row survives with its
    // restaurant unset, so ticket numbers stay gapless.
    const [survivingTicket] = await db
      .select()
      .from(supportTicketsTable)
      .where(eq(supportTicketsTable.id, ticket.id))
    expect(survivingTicket).toBeDefined()
    expect(survivingTicket!.restaurantId).toBeNull()
    expect(survivingTicket!.ticketNumber).toBe(ticket.ticketNumber)

    await db
      .delete(supportTicketsTable)
      .where(eq(supportTicketsTable.id, ticket.id))
    await db
      .delete(fileUploadsTable)
      .where(eq(fileUploadsTable.id, fileUpload.id))
  })
})

describe('restaurant lifecycle security (auth, RBAC)', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('outsider cannot delete or load settings for another restaurant', async () => {
    const victim = await fx.workspace({ plan: 'pro' })
    const outsider = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(outsider.owner, () =>
        getRestaurantSettingsAction(victim.restaurant.id)
      )
    )
    expectServerError(
      await asUser(outsider.owner, () =>
        deleteRestaurantAction({
          restaurantId: victim.restaurant.id,
          confirmation: 'DELETE'
        })
      )
    )
  })

  test('admin can manage categories but cannot delete restaurant', async () => {
    const { upsertCategoryAction } =
      await import('~/app/(app)/actions/categories')
    const { transferOwnershipAction } =
      await import('~/app/(app)/actions/members')
    const ws = await fx.workspace({ plan: 'pro' })

    expectData(
      await asUser(ws.admin, () =>
        upsertCategoryAction({
          restaurantId: ws.restaurant.id,
          name: 'Admin Cat',
          sortOrder: 0
        })
      )
    )
    expectServerError(
      await asUser(ws.admin, () =>
        deleteRestaurantAction({
          restaurantId: ws.restaurant.id,
          confirmation: 'DELETE'
        })
      )
    )
    expectServerError(
      await asUser(ws.admin, () =>
        transferOwnershipAction({
          restaurantId: ws.restaurant.id,
          newOwnerUserId: ws.staff.id,
          confirmation: 'TRANSFER'
        })
      )
    )
  })
})

describe('restaurant listing and create validation', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('getRestaurants only returns restaurants the caller belongs to', async () => {
    const a = await fx.workspace({ plan: 'pro' })
    const b = await fx.workspace({ plan: 'pro' })

    const list = await asUser(a.owner, () => getRestaurants())
    expectData(list)
    // getRestaurants returns null on unexpected DB errors; success path is an array.
    expect(list.data).not.toBeNull()
    expect(list.data!.some(r => r.id === a.restaurant.id)).toBe(true)
    expect(list.data!.some(r => r.id === b.restaurant.id)).toBe(false)
  })

  test('platform superadmin without membership cannot load or mutate a restaurant', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const superadmin = await fx.platformUser('superadmin')

    const byId = await asUser(superadmin, () =>
      getRestaurantByIdAction(ws.restaurant.id)
    )
    expect(byId?.data ?? null).toBeNull()

    expect(
      (
        await asUser(superadmin, () =>
          updateRestaurantSettingsAction(
            restaurantSettingsInput(ws.restaurant, { name: 'Hijacked' })
          )
        )
      )?.data ?? null
    ).toBeNull()

    expectServerError(
      await asUser(superadmin, () =>
        updateRestaurantThemeAction({
          restaurantId: ws.restaurant.id,
          theme: {
            light: { primary: '#000000' },
            dark: { primary: '#111111' }
          }
        })
      )
    )
  })

  test('createRestaurant rejects missing India GSTIN and bad slug', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const slug = `bad-create-${Date.now().toString(36)}`

    expectValidationError(
      await asUser(ws.owner, () =>
        createRestaurantAction({
          name: 'No GSTIN',
          slug: `${slug}-gst`,
          phone: '9876543210',
          email: `${slug}-gst@example.com`,
          addressLine1: '1 Main',
          city: 'Mumbai',
          state: 'MH',
          postalCode: '400001',
          country: 'IN',
          timezone: 'Asia/Kolkata',
          gstin: '',
          pan: 'AABCU9603R',
          numberOfTables: 1
        })
      )
    )

    expectValidationError(
      await asUser(ws.owner, () =>
        createRestaurantAction({
          name: 'Bad Slug',
          slug: 'Not Valid!',
          phone: '9876543210',
          email: `${slug}-slug@example.com`,
          addressLine1: '1 Main',
          city: 'Mumbai',
          state: 'MH',
          postalCode: '400001',
          country: 'IN',
          timezone: 'Asia/Kolkata',
          gstin: '27AABCU9603R1ZM',
          pan: 'AABCU9603R',
          numberOfTables: 1
        })
      )
    )
  })
})
