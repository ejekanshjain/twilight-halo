/**
 * @fileoverview Database seed script for the platform.
 *
 * This script creates a complete starter dataset for local development:
 *
 * - Users (admin + users)
 * - Restaurants and ownership mapping
 * - Restaurant dining tables
 * - Tax classes and tax rates (Sales Tax + GST)
 * - Menu categories and menu items
 * - Item images
 * - Add-on groups and add-ons
 * - A week of sample orders, invoices, payments, refunds, and live sessions,
 *   only when asked for with `--demo`
 *
 * All inserts are executed inside a single transaction for atomicity.
 * If any insert fails, every change in this run is rolled back.
 */

import { db } from '~/db'
import {
  menuCategoriesTable,
  menuItemAddOnGroupsTable,
  menuItemAddOnsTable,
  menuItemImagesTable,
  menuItemsTable,
  planPricesTable,
  plansTable,
  restaurantsTable,
  restaurantTablesTable,
  restaurantUsersTable,
  subscriptionsTable,
  taxClassesTable,
  taxRatesTable,
  usersTable
} from '~/db/schema'
import { generateDemoData } from '~/lib/demo-data/generate'

export type SeedOptions = {
  /**
   * Generate a week of sample trading data per restaurant, as
   * `~/lib/demo-data` does for the Settings buttons. Off by default.
   */
  demoData?: boolean
}

/**
 * Main seeding entry point.
 *
 * Insert order is intentional to satisfy foreign key dependencies:
 *
 * 1. Users
 * 2. Restaurants
 * 3. Restaurant memberships
 * 4. Restaurant tables
 * 5. Tax classes and rates
 * 6. Menu categories
 * 7. Menu items
 * 8. Menu item images
 * 9. Add-on groups and add-ons
 * 10. Sample trading data, generated per restaurant when `demoData` is on
 */
export async function seedDatabase(
  database: typeof db = db,
  options: SeedOptions = {}
) {
  const { demoData = false } = options

  const today = new Date()
  const oneYearLater = new Date(today)
  oneYearLater.setUTCFullYear(oneYearLater.getUTCFullYear() + 1)

  // Wrap the entire seeding flow in one transaction (all-or-nothing behavior).
  await database.transaction(async tx => {
    // -------------------------------------------------------------------------
    // SECTION 1: Users
    // -------------------------------------------------------------------------

    // Create user IDs up front so they can be reused in mapping tables.
    const superadmin1Id = usersTable.id.defaultFn!()
    const superadmin2Id = usersTable.id.defaultFn!()

    const user1Id = usersTable.id.defaultFn!()
    const user2Id = usersTable.id.defaultFn!()
    const user3Id = usersTable.id.defaultFn!()

    // Seed two superadmin and three regular users, one owner per restaurant.
    await tx.insert(usersTable).values([
      {
        id: superadmin1Id,
        name: 'Ekansh Jain',
        email: 'ejekanshjain@gmail.com',
        emailVerified: true,
        role: 'superadmin'
      },
      {
        id: superadmin2Id,
        name: 'Yashasvi Jhala',
        email: 'yjhala58@gmail.com',
        emailVerified: true,
        role: 'superadmin'
      },
      {
        id: user1Id,
        name: 'John Doe',
        email: 'johndoe@example.com',
        role: 'user'
      },
      {
        id: user2Id,
        name: 'Jane Smith',
        email: 'janesmith@example.com',
        role: 'user'
      },
      {
        id: user3Id,
        name: 'Oliver Bennett',
        email: 'oliverbennett@example.com',
        role: 'user'
      }
    ])

    // Seed plans
    const plan1Id = plansTable.id.defaultFn!()
    const plan2Id = plansTable.id.defaultFn!()
    const plan3Id = plansTable.id.defaultFn!()
    const plan4Id = plansTable.id.defaultFn!()
    await tx.insert(plansTable).values([
      {
        id: plan1Id,
        name: 'Essentials Plan',
        code: 'essentials',
        description: 'Basic features for small restaurants',
        sortOrder: 0,
        maxTables: 20,
        maxMenuItems: 100,
        maxStaffUsers: 5,
        maxOrdersPerMonth: 0,
        maxStorageMb: 100,
        enableTheme: false,
        enableOrdering: false,
        enableInvoicing: false,
        enablePayments: false
      },
      {
        id: plan2Id,
        name: 'Pro Plan',
        code: 'pro',
        description: 'Advanced features for growing restaurants',
        sortOrder: 1,
        popular: true,
        maxTables: 50,
        maxMenuItems: 200,
        maxStaffUsers: 20,
        maxOrdersPerMonth: 10000,
        maxStorageMb: 500,
        enableTheme: true,
        enableOrdering: true,
        enableInvoicing: true,
        enablePayments: true
      },
      {
        id: plan3Id,
        name: 'Ultimate Plan',
        code: 'ultimate',
        description: 'Premium features for large restaurants',
        sortOrder: 2,
        maxTables: 100,
        maxMenuItems: 500,
        maxStaffUsers: 50,
        maxOrdersPerMonth: 100000,
        maxStorageMb: 2000,
        enableTheme: true,
        enableOrdering: true,
        enableInvoicing: true,
        enablePayments: true
      },
      {
        id: plan4Id,
        name: 'Trial Plan',
        code: 'trial',
        description: '',
        hidden: true,
        trial: true,
        sortOrder: -1,
        maxTables: 100,
        maxMenuItems: 500,
        maxStaffUsers: 50,
        maxOrdersPerMonth: 100000,
        maxStorageMb: 2000,
        enableTheme: true,
        enableOrdering: true,
        enableInvoicing: true,
        enablePayments: true
      }
    ])

    await tx.insert(planPricesTable).values([
      {
        planId: plan1Id,
        currencyCode: 'INR',
        cycle: 'monthly',
        displayAmount: '1799',
        effectiveFrom: today
      },
      {
        planId: plan1Id,
        currencyCode: 'INR',
        cycle: 'annual',
        displayAmount: '17999',
        effectiveFrom: today
      },
      {
        planId: plan1Id,
        currencyCode: 'USD',
        cycle: 'monthly',
        displayAmount: '20.00',
        effectiveFrom: today
      },
      {
        planId: plan1Id,
        currencyCode: 'USD',
        cycle: 'annual',
        displayAmount: '200.00',
        effectiveFrom: today
      },
      {
        planId: plan1Id,
        currencyCode: 'GBP',
        cycle: 'monthly',
        displayAmount: '16.00',
        effectiveFrom: today
      },
      {
        planId: plan1Id,
        currencyCode: 'GBP',
        cycle: 'annual',
        displayAmount: '160.00',
        effectiveFrom: today
      },
      {
        planId: plan2Id,
        currencyCode: 'INR',
        cycle: 'monthly',
        displayAmount: '2999',
        effectiveFrom: today
      },
      {
        planId: plan2Id,
        currencyCode: 'INR',
        cycle: 'annual',
        displayAmount: '29999',
        effectiveFrom: today
      },
      {
        planId: plan2Id,
        currencyCode: 'USD',
        cycle: 'monthly',
        displayAmount: '35.00',
        effectiveFrom: today
      },
      {
        planId: plan2Id,
        currencyCode: 'USD',
        cycle: 'annual',
        displayAmount: '350.00',
        effectiveFrom: today
      },
      {
        planId: plan2Id,
        currencyCode: 'GBP',
        cycle: 'monthly',
        displayAmount: '28.00',
        effectiveFrom: today
      },
      {
        planId: plan2Id,
        currencyCode: 'GBP',
        cycle: 'annual',
        displayAmount: '280.00',
        effectiveFrom: today
      },
      {
        planId: plan3Id,
        currencyCode: 'INR',
        cycle: 'monthly',
        displayAmount: '5999',
        effectiveFrom: today
      },
      {
        planId: plan3Id,
        currencyCode: 'INR',
        cycle: 'annual',
        displayAmount: '59999',
        effectiveFrom: today
      },
      {
        planId: plan3Id,
        currencyCode: 'USD',
        cycle: 'monthly',
        displayAmount: '75.00',
        effectiveFrom: today
      },
      {
        planId: plan3Id,
        currencyCode: 'USD',
        cycle: 'annual',
        displayAmount: '750.00',
        effectiveFrom: today
      },
      {
        planId: plan3Id,
        currencyCode: 'GBP',
        cycle: 'monthly',
        displayAmount: '60.00',
        effectiveFrom: today
      },
      {
        planId: plan3Id,
        currencyCode: 'GBP',
        cycle: 'annual',
        displayAmount: '600.00',
        effectiveFrom: today
      }
    ])

    // -------------------------------------------------------------------------
    // SECTION 2: Restaurants
    // -------------------------------------------------------------------------

    // US, India, and UK restaurants with different currency and tax setups.
    const restaurant1Id = restaurantsTable.id.defaultFn!()
    const restaurant2Id = restaurantsTable.id.defaultFn!()
    const restaurant3Id = restaurantsTable.id.defaultFn!()
    await tx.insert(restaurantsTable).values([
      {
        id: restaurant1Id,
        name: 'Pizza Place',
        slug: 'pizza-place',
        phone: '123-456-7890',
        email: 'pizza@example.com',
        addressLine1: '123 Main St',
        addressLine2: 'Suite 100',
        city: 'Anytown',
        state: 'CA',
        postalCode: '12345',
        country: 'US',
        currencyCode: 'USD',
        timezone: 'America/Los_Angeles',
        taxRounding: 'invoice',
        roundingMode: 'half_up',
        enableOrdering: true,
        enablePayment: false,
        logoUrl: 'https://images.unsplash.com/photo-1513104890138-7c749659a591',
        ownerId: user1Id
      },
      {
        id: restaurant2Id,
        name: 'Ice Cream Parlor',
        slug: 'ice-cream-parlor',
        phone: '9876543210',
        email: 'icecream@example.com',
        addressLine1: '456 Elm St',
        addressLine2: '',
        city: 'Udaipur',
        state: 'Rajasthan',
        postalCode: '313001',
        country: 'IN',
        currencyCode: 'INR',
        timezone: 'Asia/Kolkata',
        taxRounding: 'line',
        roundingMode: 'half_up',
        enableOrdering: true,
        enablePayment: false,
        gstin: '27ABCDE1234F1Z5',
        pan: 'ABCDE1234F',
        logoUrl: 'https://images.unsplash.com/photo-1501443762994-82bd5dace89a',
        ownerId: user2Id
      },
      {
        id: restaurant3Id,
        name: 'The Green Fork',
        slug: 'the-green-fork',
        phone: '020 7946 0123',
        email: 'greenfork@example.com',
        addressLine1: '12 Camden High Street',
        addressLine2: '',
        city: 'London',
        state: '',
        postalCode: 'NW1 0JH',
        country: 'GB',
        currencyCode: 'GBP',
        timezone: 'Europe/London',
        taxRounding: 'invoice',
        roundingMode: 'half_up',
        enableOrdering: true,
        enablePayment: false,
        taxNumber: 'GB123456789',
        logoUrl: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd',
        ownerId: user3Id
      }
    ])

    // Seed per-restaurant subscriptions
    await tx.insert(subscriptionsTable).values([
      {
        restaurantId: restaurant1Id,
        planId: plan3Id,
        startedAt: today,
        endsAt: oneYearLater
      },
      {
        restaurantId: restaurant2Id,
        planId: plan3Id,
        startedAt: today,
        endsAt: oneYearLater
      },
      {
        restaurantId: restaurant3Id,
        planId: plan3Id,
        startedAt: today,
        endsAt: oneYearLater
      }
    ])

    // Link users to their respective restaurants as owners.
    await tx.insert(restaurantUsersTable).values([
      {
        restaurantId: restaurant1Id,
        userId: user1Id,
        role: 'owner'
      },
      {
        restaurantId: restaurant2Id,
        userId: user2Id,
        role: 'owner'
      },
      {
        restaurantId: restaurant1Id,
        userId: superadmin1Id,
        role: 'admin'
      },
      {
        restaurantId: restaurant1Id,
        userId: superadmin2Id,
        role: 'admin'
      },
      {
        restaurantId: restaurant2Id,
        userId: superadmin1Id,
        role: 'admin'
      },
      {
        restaurantId: restaurant2Id,
        userId: superadmin2Id,
        role: 'admin'
      },
      { restaurantId: restaurant3Id, userId: user3Id, role: 'owner' },
      { restaurantId: restaurant3Id, userId: superadmin1Id, role: 'admin' },
      { restaurantId: restaurant3Id, userId: superadmin2Id, role: 'admin' }
    ])

    // -------------------------------------------------------------------------
    // SECTION 3: Restaurant Tables
    // -------------------------------------------------------------------------

    // Seed a dining room per restaurant. Six tables give the sample data
    // generator room to spread sittings and still leave tables free for the
    // live sessions it opens on today's date.
    const tableCapacities = [4, 2, 6, 4, 2, 8]
    await tx.insert(restaurantTablesTable).values(
      [restaurant1Id, restaurant2Id, restaurant3Id].flatMap(restaurantId =>
        tableCapacities.map((capacity, index) => ({
          restaurantId,
          name: `Table ${index + 1}`,
          slug: `table-${index + 1}`,
          capacity
        }))
      )
    )

    // -------------------------------------------------------------------------
    // SECTION 4: Tax Configuration
    // -------------------------------------------------------------------------

    // Create one tax class per restaurant based on region/business rules.
    const salesTaxId = taxClassesTable.id.defaultFn!()
    const GST5Id = taxClassesTable.id.defaultFn!()
    const VAT20Id = taxClassesTable.id.defaultFn!()
    await tx.insert(taxClassesTable).values([
      {
        id: salesTaxId,
        name: 'Sales Tax',
        isDefault: true,
        includedInPrice: false,
        restaurantId: restaurant1Id
      },
      {
        id: GST5Id,
        name: 'GST 5%',
        isDefault: true,
        includedInPrice: true,
        restaurantId: restaurant2Id
      },
      {
        id: VAT20Id,
        name: 'VAT 20%',
        isDefault: true,
        includedInPrice: true,
        restaurantId: restaurant3Id
      }
    ])

    /**
     * Seed tax rates for each tax class:
     * - US restaurant: single Sales Tax rate
     * - Indian restaurant: CGST + SGST (intrastate), IGST (interstate)
     * - UK restaurant: VAT 20% included in prices
     */
    await tx.insert(taxRatesTable).values([
      {
        taxClassId: salesTaxId,
        name: 'CA Sales Tax',
        rate: '8.25',
        priority: 0
      },
      {
        taxClassId: GST5Id,
        name: 'CGST',
        rate: '2.5', // Half of 5%
        priority: 0
      },
      {
        taxClassId: GST5Id,
        name: 'SGST',
        rate: '2.5', // Half of 5%
        priority: 1
      },
      {
        taxClassId: VAT20Id,
        name: 'VAT',
        rate: '20',
        priority: 0
      }
    ])

    // -------------------------------------------------------------------------
    // SECTION 5: Menu Categories
    // -------------------------------------------------------------------------

    // Create menu groups for each restaurant.
    const menuCategory1Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory2Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory3Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory4Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory5Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory6Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory7Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory8Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory9Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory10Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory11Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory12Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory13Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory14Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory15Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory16Id = menuCategoriesTable.id.defaultFn!()
    await tx.insert(menuCategoriesTable).values([
      // Restaurant 1 categories
      {
        id: menuCategory1Id,
        name: 'Appetizers',
        restaurantId: restaurant1Id,
        sortOrder: 0,
        imageUrl: 'https://images.unsplash.com/photo-1541529086526-db283c563270'
      },
      {
        id: menuCategory2Id,
        name: 'Main Courses',
        restaurantId: restaurant1Id,
        sortOrder: 1,
        imageUrl: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002'
      },
      {
        id: menuCategory3Id,
        name: 'Salads',
        restaurantId: restaurant1Id,
        sortOrder: 2,
        imageUrl: 'https://images.unsplash.com/photo-1546793665-c74683f339c1'
      },
      {
        id: menuCategory4Id,
        name: 'Pasta',
        restaurantId: restaurant1Id,
        sortOrder: 3,
        imageUrl: 'https://images.unsplash.com/photo-1563379926898-05f4575a45d8'
      },
      {
        id: menuCategory5Id,
        name: 'Desserts',
        restaurantId: restaurant1Id,
        sortOrder: 4,
        imageUrl: 'https://images.unsplash.com/photo-1551024601-bec78aea704b'
      },
      {
        id: menuCategory6Id,
        name: 'Sides',
        restaurantId: restaurant1Id,
        sortOrder: 5,
        imageUrl: 'https://images.unsplash.com/photo-1576107232684-1279f390859f'
      },
      {
        id: menuCategory7Id,
        name: 'Drinks',
        restaurantId: restaurant1Id,
        sortOrder: 6,
        imageUrl: 'https://images.unsplash.com/photo-1544145945-f90425340c7e'
      },
      // Restaurant 2 categories
      {
        id: menuCategory8Id,
        name: 'Desserts',
        restaurantId: restaurant2Id,
        sortOrder: 0,
        imageUrl: 'https://images.unsplash.com/photo-1497034825429-c343d7c6a68f'
      },
      {
        id: menuCategory9Id,
        name: 'Beverages',
        restaurantId: restaurant2Id,
        sortOrder: 1,
        imageUrl: 'https://images.unsplash.com/photo-1523677011781-c91d1bbe2f9e'
      },
      {
        id: menuCategory10Id,
        name: 'Sundaes',
        restaurantId: restaurant2Id,
        sortOrder: 2,
        imageUrl: 'https://images.unsplash.com/photo-1514849302-984523450cf4'
      },
      {
        id: menuCategory11Id,
        name: 'Shakes',
        restaurantId: restaurant2Id,
        sortOrder: 3,
        imageUrl: 'https://images.unsplash.com/photo-1553787499-6f9133860278'
      },
      {
        id: menuCategory12Id,
        name: 'Snacks',
        restaurantId: restaurant2Id,
        sortOrder: 4,
        imageUrl: 'https://images.unsplash.com/photo-1606491956689-2ea866880c84'
      },
      {
        id: menuCategory13Id,
        name: 'Waffles',
        restaurantId: restaurant2Id,
        sortOrder: 5,
        imageUrl: 'https://images.unsplash.com/photo-1504754524776-8f4f37790ca0'
      },
      // Restaurant 3 categories
      {
        id: menuCategory14Id,
        name: 'Starters',
        restaurantId: restaurant3Id,
        sortOrder: 0,
        imageUrl: 'https://images.unsplash.com/photo-1476718406336-bb5a9690ee2a'
      },
      {
        id: menuCategory15Id,
        name: 'Mains',
        restaurantId: restaurant3Id,
        sortOrder: 1,
        imageUrl: 'https://images.unsplash.com/photo-1493770348161-369560ae357d'
      },
      {
        id: menuCategory16Id,
        name: 'Puddings',
        restaurantId: restaurant3Id,
        sortOrder: 2,
        imageUrl: 'https://images.unsplash.com/photo-1488477181946-6428a0291777'
      }
    ])

    // -------------------------------------------------------------------------
    // SECTION 6: Menu Items
    // -------------------------------------------------------------------------

    // Generate IDs for menu items to reference from images and add-on groups.
    const menuItem1Id = menuItemsTable.id.defaultFn!()
    const menuItem2Id = menuItemsTable.id.defaultFn!()
    const menuItem3Id = menuItemsTable.id.defaultFn!()
    const menuItem4Id = menuItemsTable.id.defaultFn!()
    const menuItem5Id = menuItemsTable.id.defaultFn!()
    const menuItem6Id = menuItemsTable.id.defaultFn!()
    const menuItem7Id = menuItemsTable.id.defaultFn!()
    const menuItem8Id = menuItemsTable.id.defaultFn!()
    const menuItem9Id = menuItemsTable.id.defaultFn!()
    const menuItem10Id = menuItemsTable.id.defaultFn!()
    const menuItem11Id = menuItemsTable.id.defaultFn!()
    const menuItem12Id = menuItemsTable.id.defaultFn!()
    const menuItem13Id = menuItemsTable.id.defaultFn!()
    const menuItem14Id = menuItemsTable.id.defaultFn!()
    const menuItem15Id = menuItemsTable.id.defaultFn!()
    const menuItem16Id = menuItemsTable.id.defaultFn!()
    const menuItem17Id = menuItemsTable.id.defaultFn!()
    const menuItem18Id = menuItemsTable.id.defaultFn!()
    const menuItem19Id = menuItemsTable.id.defaultFn!()
    const menuItem20Id = menuItemsTable.id.defaultFn!()
    const menuItem21Id = menuItemsTable.id.defaultFn!()
    const menuItem22Id = menuItemsTable.id.defaultFn!()
    const menuItem23Id = menuItemsTable.id.defaultFn!()
    const menuItem24Id = menuItemsTable.id.defaultFn!()
    const menuItem25Id = menuItemsTable.id.defaultFn!()
    const menuItem26Id = menuItemsTable.id.defaultFn!()
    const menuItem27Id = menuItemsTable.id.defaultFn!()
    const menuItem28Id = menuItemsTable.id.defaultFn!()
    const menuItem29Id = menuItemsTable.id.defaultFn!()
    const menuItem30Id = menuItemsTable.id.defaultFn!()
    const menuItem31Id = menuItemsTable.id.defaultFn!()
    const menuItem32Id = menuItemsTable.id.defaultFn!()
    const menuItem33Id = menuItemsTable.id.defaultFn!()
    const menuItem34Id = menuItemsTable.id.defaultFn!()
    const menuItem35Id = menuItemsTable.id.defaultFn!()

    // Seed representative menu items across categories.
    await tx.insert(menuItemsTable).values([
      // Restaurant 1 menu items
      {
        id: menuItem1Id,
        restaurantId: restaurant1Id,
        name: 'Garlic Bread',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory1Id,
        description: 'Toasted bread with garlic and herbs',
        price: '4.99',
        compareAtPrice: '5.99',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem2Id,
        restaurantId: restaurant1Id,
        name: 'Bruschetta',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory1Id,
        description: 'Grilled bread with tomatoes, basil, and olive oil',
        price: '6.49',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem3Id,
        restaurantId: restaurant1Id,
        name: 'Mozzarella Sticks',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory1Id,
        description: 'Crispy fried mozzarella served with marinara',
        price: '7.99',
        sortOrder: 2,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem4Id,
        restaurantId: restaurant1Id,
        name: 'Margherita Pizza',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory2Id,
        description: 'Classic pizza with tomato sauce, mozzarella, and basil',
        price: '12.99',
        compareAtPrice: '14.99',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem5Id,
        restaurantId: restaurant1Id,
        name: 'Pepperoni Pizza',
        status: 'active',
        type: 'non_veg',
        categoryId: menuCategory2Id,
        description: 'Pizza topped with pepperoni slices',
        price: '14.99',
        compareAtPrice: '16.99',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem6Id,
        restaurantId: restaurant1Id,
        name: 'BBQ Chicken Pizza',
        status: 'active',
        type: 'non_veg',
        categoryId: menuCategory2Id,
        description: 'BBQ sauce, chicken, onions, and mozzarella',
        price: '16.49',
        sortOrder: 2,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem7Id,
        restaurantId: restaurant1Id,
        name: 'Caesar Salad',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory3Id,
        description: 'Romaine, croutons, parmesan, and Caesar dressing',
        price: '9.49',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem8Id,
        restaurantId: restaurant1Id,
        name: 'Greek Salad',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory3Id,
        description: 'Cucumber, tomato, olives, feta, and oregano',
        price: '9.99',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem9Id,
        restaurantId: restaurant1Id,
        name: 'Penne Alfredo',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory4Id,
        description: 'Creamy Alfredo sauce with penne pasta',
        price: '13.49',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem10Id,
        restaurantId: restaurant1Id,
        name: 'Spaghetti Arrabbiata',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory4Id,
        description: 'Spicy tomato sauce with spaghetti',
        price: '12.99',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem11Id,
        restaurantId: restaurant1Id,
        name: 'Tiramisu',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory5Id,
        description: 'Coffee-soaked ladyfingers with mascarpone cream',
        price: '7.49',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem12Id,
        restaurantId: restaurant1Id,
        name: 'Chocolate Lava Cake',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory5Id,
        description: 'Warm chocolate cake with a molten center',
        price: '7.99',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem13Id,
        restaurantId: restaurant1Id,
        name: 'French Fries',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory6Id,
        description: 'Crispy golden fries with house seasoning',
        price: '3.99',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem14Id,
        restaurantId: restaurant1Id,
        name: 'Onion Rings',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory6Id,
        description: 'Battered onion rings served with dipping sauce',
        price: '4.49',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem15Id,
        restaurantId: restaurant1Id,
        name: 'Cola',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory7Id,
        description: 'Chilled cola served with ice',
        price: '2.49',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem16Id,
        restaurantId: restaurant1Id,
        name: 'Lemonade',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory7Id,
        description: 'Fresh lemonade with a hint of mint',
        price: '2.99',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      // Restaurant 2 menu items
      {
        id: menuItem17Id,
        restaurantId: restaurant2Id,
        name: 'Chocolate Ice Cream',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory8Id,
        description: 'Rich and creamy chocolate ice cream',
        price: '30',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem18Id,
        restaurantId: restaurant2Id,
        name: 'Vanilla Ice Cream',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory8Id,
        description: 'Classic vanilla ice cream made with real vanilla beans',
        price: '25',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem19Id,
        restaurantId: restaurant2Id,
        name: 'Mango Lassi',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory9Id,
        description: 'Refreshing mango yogurt drink with a hint of cardamom',
        price: '35',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem20Id,
        restaurantId: restaurant2Id,
        name: 'Cold Coffee',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory9Id,
        description: 'Chilled coffee blended with milk and ice',
        price: '60',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem21Id,
        restaurantId: restaurant2Id,
        name: 'Brownie Sundae',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory10Id,
        description:
          'Vanilla ice cream with brownie, chocolate sauce, and nuts',
        price: '120',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem22Id,
        restaurantId: restaurant2Id,
        name: 'Fruit Sundae',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory10Id,
        description: 'Assorted fruits with ice cream and honey',
        price: '110',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem23Id,
        restaurantId: restaurant2Id,
        name: 'Strawberry Milkshake',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory11Id,
        description: 'Strawberry shake topped with whipped cream',
        price: '90',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem24Id,
        restaurantId: restaurant2Id,
        name: 'Chocolate Milkshake',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory11Id,
        description: 'Chocolate shake blended with ice cream',
        price: '95',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem25Id,
        restaurantId: restaurant2Id,
        name: 'Samosa',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory12Id,
        description: 'Crispy pastry stuffed with spiced potatoes',
        price: '25',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem26Id,
        restaurantId: restaurant2Id,
        name: 'Chocolate Waffle',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory13Id,
        description: 'Warm waffle topped with chocolate sauce',
        price: '140',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem27Id,
        restaurantId: restaurant2Id,
        name: 'Strawberry Waffle',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory13Id,
        description: 'Warm waffle topped with strawberry sauce',
        price: '145',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: GST5Id
      },
      // Restaurant 3 menu items, every one vegetarian or vegan
      {
        id: menuItem28Id,
        restaurantId: restaurant3Id,
        name: 'Soup of the Day',
        status: 'active',
        type: 'vegan',
        categoryId: menuCategory14Id,
        description: 'Seasonal vegetable soup with crusty sourdough',
        price: '6.50',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: VAT20Id
      },
      {
        id: menuItem29Id,
        restaurantId: restaurant3Id,
        name: 'Halloumi Fries',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory14Id,
        description: 'Crispy halloumi with pomegranate and mint yoghurt',
        price: '7.95',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: VAT20Id
      },
      {
        id: menuItem30Id,
        restaurantId: restaurant3Id,
        name: 'Welsh Rarebit',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory14Id,
        description: 'Toasted bread under a mustard and cheddar sauce',
        price: '7.25',
        sortOrder: 2,
        isTaxable: true,
        taxClassId: VAT20Id
      },
      {
        id: menuItem31Id,
        restaurantId: restaurant3Id,
        name: 'Cheese and Onion Pie',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory15Id,
        description:
          'Shortcrust pie with mature cheddar and onion, mash, and gravy',
        price: '14.50',
        compareAtPrice: '16.00',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: VAT20Id
      },
      {
        id: menuItem32Id,
        restaurantId: restaurant3Id,
        name: 'Nut Roast',
        status: 'active',
        type: 'vegan',
        categoryId: menuCategory15Id,
        description: 'Roast vegetables, roast potatoes, and onion gravy',
        price: '15.95',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: VAT20Id
      },
      {
        id: menuItem33Id,
        restaurantId: restaurant3Id,
        name: 'Cauliflower Cheese Bake',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory15Id,
        description: 'Baked cauliflower in mature cheddar sauce with greens',
        price: '13.75',
        sortOrder: 2,
        isTaxable: true,
        taxClassId: VAT20Id
      },
      {
        id: menuItem34Id,
        restaurantId: restaurant3Id,
        name: 'Sticky Toffee Pudding',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory16Id,
        description: 'Date sponge with toffee sauce and vanilla ice cream',
        price: '7.50',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: VAT20Id
      },
      {
        id: menuItem35Id,
        restaurantId: restaurant3Id,
        name: 'Apple Crumble',
        status: 'active',
        type: 'vegan',
        categoryId: menuCategory16Id,
        description: 'Bramley apple crumble with oat topping and custard',
        price: '6.95',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: VAT20Id
      }
    ])

    // -------------------------------------------------------------------------
    // SECTION 7: Menu Item Images
    // -------------------------------------------------------------------------

    // Attach one display image per menu item.
    await tx.insert(menuItemImagesTable).values([
      {
        menuItemId: menuItem1Id,
        url: 'https://images.unsplash.com/photo-1619535860434-ba1d8fa12536',
        altText: 'Garlic Bread'
      },
      {
        menuItemId: menuItem2Id,
        url: 'https://images.unsplash.com/photo-1572695157366-5e585ab2b69f',
        altText: 'Bruschetta'
      },
      {
        menuItemId: menuItem3Id,
        url: 'https://images.unsplash.com/photo-1531749668029-2db88e4276c7',
        altText: 'Mozzarella Sticks'
      },
      {
        menuItemId: menuItem4Id,
        url: 'https://images.unsplash.com/photo-1598023696416-0193a0bcd302',
        altText: 'Margherita Pizza'
      },
      {
        menuItemId: menuItem5Id,
        url: 'https://images.unsplash.com/photo-1692737580547-b45bb4a02356',
        altText: 'Pepperoni Pizza'
      },
      {
        menuItemId: menuItem6Id,
        url: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38',
        altText: 'BBQ Chicken Pizza'
      },
      {
        menuItemId: menuItem7Id,
        url: 'https://images.unsplash.com/photo-1550304943-4f24f54ddde9',
        altText: 'Caesar Salad'
      },
      {
        menuItemId: menuItem8Id,
        url: 'https://images.unsplash.com/photo-1540420773420-3366772f4999',
        altText: 'Greek Salad'
      },
      {
        menuItemId: menuItem9Id,
        url: 'https://images.unsplash.com/photo-1555949258-eb67b1ef0ceb',
        altText: 'Penne Alfredo'
      },
      {
        menuItemId: menuItem10Id,
        url: 'https://images.unsplash.com/photo-1626844131082-256783844137',
        altText: 'Spaghetti Arrabbiata'
      },
      {
        menuItemId: menuItem11Id,
        url: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9',
        altText: 'Tiramisu'
      },
      {
        menuItemId: menuItem12Id,
        url: 'https://images.unsplash.com/photo-1617305855058-336d24456869',
        altText: 'Chocolate Lava Cake'
      },
      {
        menuItemId: menuItem13Id,
        url: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877',
        altText: 'French Fries'
      },
      {
        menuItemId: menuItem14Id,
        url: 'https://images.unsplash.com/photo-1639024471283-03518883512d',
        altText: 'Onion Rings'
      },
      {
        menuItemId: menuItem15Id,
        url: 'https://images.unsplash.com/photo-1554866585-cd94860890b7',
        altText: 'Cola'
      },
      {
        menuItemId: menuItem16Id,
        url: 'https://images.unsplash.com/photo-1621263764928-df1444c5e859',
        altText: 'Lemonade'
      },
      {
        menuItemId: menuItem17Id,
        url: 'https://images.unsplash.com/photo-1580915411954-282cb1b0d780',
        altText: 'Chocolate Ice Cream'
      },
      {
        menuItemId: menuItem18Id,
        url: 'https://images.unsplash.com/photo-1570197788417-0e82375c9371',
        altText: 'Vanilla Ice Cream'
      },
      {
        menuItemId: menuItem19Id,
        url: 'https://images.unsplash.com/photo-1623065422902-30a2d299bbe4',
        altText: 'Mango Lassi'
      },
      {
        menuItemId: menuItem20Id,
        url: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5',
        altText: 'Cold Coffee'
      },
      {
        menuItemId: menuItem21Id,
        url: 'https://images.unsplash.com/photo-1624353365286-3f8d62daad51',
        altText: 'Brownie Sundae'
      },
      {
        menuItemId: menuItem22Id,
        url: 'https://images.unsplash.com/photo-1629385701021-fcd568a743e8',
        altText: 'Fruit Sundae'
      },
      {
        menuItemId: menuItem23Id,
        url: 'https://images.unsplash.com/photo-1579954115545-a95591f28bfc',
        altText: 'Strawberry Milkshake'
      },
      {
        menuItemId: menuItem24Id,
        url: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699',
        altText: 'Chocolate Milkshake'
      },
      {
        menuItemId: menuItem25Id,
        url: 'https://images.unsplash.com/photo-1601050690597-df0568f70950',
        altText: 'Samosa'
      },
      {
        menuItemId: menuItem26Id,
        url: 'https://images.unsplash.com/photo-1562376552-0d160a2f238d',
        altText: 'Chocolate Waffle'
      },
      {
        menuItemId: menuItem27Id,
        url: 'https://images.unsplash.com/photo-1568051243851-f9b136146e97',
        altText: 'Strawberry Waffle'
      },
      {
        menuItemId: menuItem28Id,
        url: 'https://images.unsplash.com/photo-1547592166-23ac45744acd',
        altText: 'Soup of the Day'
      },
      {
        menuItemId: menuItem29Id,
        url: 'https://images.unsplash.com/photo-1518013431117-eb1465fa5752',
        altText: 'Halloumi Fries'
      },
      {
        menuItemId: menuItem30Id,
        url: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af',
        altText: 'Welsh Rarebit'
      },
      {
        menuItemId: menuItem31Id,
        url: 'https://images.unsplash.com/photo-1587248720327-8eb72564be1e',
        altText: 'Cheese and Onion Pie'
      },
      {
        menuItemId: menuItem32Id,
        url: 'https://images.unsplash.com/photo-1547496502-affa22d38842',
        altText: 'Nut Roast'
      },
      {
        menuItemId: menuItem33Id,
        url: 'https://images.unsplash.com/photo-1510629954389-c1e0da47d414',
        altText: 'Cauliflower Cheese Bake'
      },
      {
        menuItemId: menuItem34Id,
        url: 'https://images.unsplash.com/photo-1551024506-0bccd828d307',
        altText: 'Sticky Toffee Pudding'
      },
      {
        menuItemId: menuItem35Id,
        url: 'https://images.unsplash.com/photo-1621743478914-cc8a86d7e7b5',
        altText: 'Apple Crumble'
      }
    ])

    // -------------------------------------------------------------------------
    // SECTION 8: Add-on Groups and Add-ons
    // -------------------------------------------------------------------------

    // Create configuration groups used to customize selected items.
    const addOnGroup1Id = menuItemAddOnGroupsTable.id.defaultFn!()
    const addOnGroup2Id = menuItemAddOnGroupsTable.id.defaultFn!()
    const addOnGroup3Id = menuItemAddOnGroupsTable.id.defaultFn!()
    const addOnGroup4Id = menuItemAddOnGroupsTable.id.defaultFn!()
    await tx.insert(menuItemAddOnGroupsTable).values([
      {
        id: addOnGroup1Id,
        menuItemId: menuItem4Id,
        name: 'Extra Toppings'
      },
      {
        id: addOnGroup2Id,
        menuItemId: menuItem19Id,
        name: 'Size Options',
        isRequired: true,
        minSelections: 1,
        maxSelections: 1
      },
      {
        id: addOnGroup3Id,
        menuItemId: menuItem31Id,
        name: 'Sides'
      },
      {
        id: addOnGroup4Id,
        menuItemId: menuItem34Id,
        name: 'Served With',
        isRequired: true,
        minSelections: 1,
        maxSelections: 1
      }
    ])

    // Seed choices for each add-on group with display order and price delta.
    await tx.insert(menuItemAddOnsTable).values([
      {
        groupId: addOnGroup1Id,
        name: 'Olives',
        price: '1.5',
        sortOrder: 0
      },
      {
        groupId: addOnGroup1Id,
        name: 'Sweetcorn',
        price: '1.5',
        sortOrder: 1
      },
      {
        groupId: addOnGroup1Id,
        name: 'Extra Cheese',
        price: '2',
        sortOrder: 2
      },
      {
        groupId: addOnGroup2Id,
        name: 'Regular',
        price: '0',
        sortOrder: 0
      },
      {
        groupId: addOnGroup2Id,
        name: 'Large',
        price: '10',
        sortOrder: 1
      },
      {
        groupId: addOnGroup3Id,
        name: 'Mushy Peas',
        price: '2.50',
        sortOrder: 0
      },
      {
        groupId: addOnGroup3Id,
        name: 'Chips',
        price: '3.00',
        sortOrder: 1
      },
      {
        groupId: addOnGroup3Id,
        name: 'Extra Gravy',
        price: '1.00',
        sortOrder: 2
      },
      {
        groupId: addOnGroup4Id,
        name: 'Vanilla Ice Cream',
        price: '0',
        sortOrder: 0
      },
      {
        groupId: addOnGroup4Id,
        name: 'Custard',
        price: '0',
        sortOrder: 1
      },
      {
        groupId: addOnGroup4Id,
        name: 'Clotted Cream',
        price: '1.50',
        sortOrder: 2
      }
    ])

    // -------------------------------------------------------------------------
    // SECTION 10: Sample Trading Data
    // -------------------------------------------------------------------------

    // A week of orders, invoices, payments, refunds, reviews, and live table
    // sessions per restaurant, so a seeded database shows a working dashboard
    // and populated reports on first login. Off unless asked for: a seed is the
    // starting point for real data, and sample rows would mix into it.
    if (demoData) {
      for (const [restaurantId, ownerId] of [
        [restaurant1Id, user1Id],
        [restaurant2Id, user2Id],
        [restaurant3Id, user3Id]
      ] as [string, string][]) {
        await generateDemoData(tx, { restaurantId, actorUserId: ownerId })
      }
    }
  })
}

// Execute the seeding function and exit the process on completion.
// Pass --demo to add a week of sample trading data (`bun run db:seed:demo`).
if (import.meta.main) {
  seedDatabase(db, { demoData: process.argv.includes('--demo') }).then(() =>
    process.exit()
  )
}
