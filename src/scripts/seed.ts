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
  paymentGatewaysTable,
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
import { encryptGatewaySecret } from '~/lib/payment-gateway-crypto'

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
 */
async function main() {
  const today = new Date()
  const oneYearLater = new Date(today)
  oneYearLater.setUTCFullYear(oneYearLater.getUTCFullYear() + 1)

  // Wrap the entire seeding flow in one transaction (all-or-nothing behavior).
  await db.transaction(async tx => {
    // -------------------------------------------------------------------------
    // SECTION 1: Users
    // -------------------------------------------------------------------------

    // Create user IDs up front so they can be reused in mapping tables.
    const superadmin1Id = usersTable.id.defaultFn!()
    const superadmin2Id = usersTable.id.defaultFn!()

    const user1Id = usersTable.id.defaultFn!()
    const user2Id = usersTable.id.defaultFn!()

    // Seed two superadmin and two regular users.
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
        name: 'Lala Kumar',
        email: 'lalakumar@example.com',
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
        maxRestaurants: 1,
        maxTablesPerRestaurant: 20,
        maxMenuItems: 100,
        maxStaffUsers: 5,
        maxOrdersPerMonth: 0,
        enableTheme: false,
        enableOrdering: false,
        enableInvoicing: false,
        enablePayments: false,
        enableEmailIntegration: false,
        enableWhatsappIntegration: false
      },
      {
        id: plan2Id,
        name: 'Pro Plan',
        code: 'pro',
        description: 'Advanced features for growing restaurants',
        sortOrder: 1,
        popular: true,
        maxRestaurants: 5,
        maxTablesPerRestaurant: 50,
        maxMenuItems: 200,
        maxStaffUsers: 20,
        maxOrdersPerMonth: 100000,
        enableTheme: true,
        enableOrdering: true,
        enableInvoicing: false,
        enablePayments: false,
        enableEmailIntegration: false,
        enableWhatsappIntegration: false
      },
      {
        id: plan3Id,
        name: 'Ultimate Plan',
        code: 'ultimate',
        description: 'Premium features for large restaurants',
        sortOrder: 2,
        maxRestaurants: 25,
        maxTablesPerRestaurant: 100,
        maxMenuItems: 500,
        maxStaffUsers: 100,
        maxOrdersPerMonth: 1000000,
        enableTheme: true,
        enableOrdering: true,
        enableInvoicing: true,
        enablePayments: true,
        enableEmailIntegration: true,
        enableWhatsappIntegration: true
      },
      {
        id: plan4Id,
        name: 'Trial Plan',
        code: 'trial',
        description: '',
        hidden: true,
        trial: true,
        sortOrder: -1,
        maxRestaurants: 25,
        maxTablesPerRestaurant: 100,
        maxMenuItems: 500,
        maxStaffUsers: 100,
        maxOrdersPerMonth: 1000000,
        enableTheme: true,
        enableOrdering: true,
        enableInvoicing: true,
        enablePayments: true,
        enableEmailIntegration: true,
        enableWhatsappIntegration: true
      }
    ])

    // const ultimatePlanUSDPriceId = planPricesTable.id.defaultFn!()
    const ultimatePlanINRPriceId = planPricesTable.id.defaultFn!()
    await tx.insert(planPricesTable).values([
      {
        planId: plan1Id,
        currencyCode: 'INR',
        cycle: 'monthly',
        amountInSmallestUnit: 59900,
        displayAmount: '599',
        effectiveFrom: today,
        razorpayPlanId: 'test'
      },
      {
        planId: plan1Id,
        currencyCode: 'INR',
        cycle: 'annual',
        amountInSmallestUnit: 599900,
        displayAmount: '5999',
        effectiveFrom: today,
        razorpayPlanId: 'test'
      },
      // {
      //   planId: plan1Id,
      //   currencyCode: 'USD',
      //   cycle: 'monthly',
      //   amountInSmallestUnit: 999,
      //   displayAmount: '9.99',
      //   effectiveFrom: today,
      //   stripePriceId: 'test'
      // },
      // {
      //   planId: plan1Id,
      //   currencyCode: 'USD',
      //   cycle: 'annual',
      //   amountInSmallestUnit: 9999,
      //   displayAmount: '99.99',
      //   effectiveFrom: today,
      //   stripePriceId: 'test'
      // },
      {
        planId: plan2Id,
        currencyCode: 'INR',
        cycle: 'monthly',
        amountInSmallestUnit: 149900,
        displayAmount: '1499',
        effectiveFrom: today,
        razorpayPlanId: 'test'
      },
      {
        planId: plan2Id,
        currencyCode: 'INR',
        cycle: 'annual',
        amountInSmallestUnit: 1499900,
        displayAmount: '14999',
        effectiveFrom: today,
        razorpayPlanId: 'test'
      },
      // {
      //   planId: plan2Id,
      //   currencyCode: 'USD',
      //   cycle: 'monthly',
      //   amountInSmallestUnit: 2999,
      //   displayAmount: '29.99',
      //   effectiveFrom: today,
      //   stripePriceId: 'test'
      // },
      // {
      //   planId: plan2Id,
      //   currencyCode: 'USD',
      //   cycle: 'annual',
      //   amountInSmallestUnit: 29999,
      //   displayAmount: '299.99',
      //   effectiveFrom: today,
      //   stripePriceId: 'test'
      // },
      {
        planId: plan3Id,
        currencyCode: 'INR',
        cycle: 'monthly',
        amountInSmallestUnit: 399900,
        displayAmount: '3999',
        effectiveFrom: today,
        razorpayPlanId: 'test'
      },
      {
        id: ultimatePlanINRPriceId,
        planId: plan3Id,
        currencyCode: 'INR',
        cycle: 'annual',
        amountInSmallestUnit: 3999900,
        displayAmount: '39999',
        effectiveFrom: today,
        razorpayPlanId: 'test'
      }
      // {
      //   planId: plan3Id,
      //   currencyCode: 'USD',
      //   cycle: 'monthly',
      //   amountInSmallestUnit: 9999,
      //   displayAmount: '99.99',
      //   effectiveFrom: today,
      //   stripePriceId: 'test'
      // },
      // {
      //   id: ultimatePlanUSDPriceId,
      //   planId: plan3Id,
      //   currencyCode: 'USD',
      //   cycle: 'annual',
      //   amountInSmallestUnit: 99999,
      //   displayAmount: '999.99',
      //   effectiveFrom: today,
      //   stripePriceId: 'test'
      // }
    ])

    // Insert payment gateways
    // const stripePgId = paymentGatewaysTable.id.defaultFn!()
    const razorpayPgId = paymentGatewaysTable.id.defaultFn!()
    await tx.insert(paymentGatewaysTable).values([
      // {
      //   id: stripePgId,
      //   name: 'Stripe Test',
      //   integration: 'Stripe',
      //   config: {
      //     id: 'stripe',
      //     secret: encryptGatewaySecret('secret'),
      //     webhookSecret: encryptGatewaySecret('whsec_test')
      //   }
      // },
      {
        id: razorpayPgId,
        name: 'Razorpay Test',
        integration: 'Razorpay',
        config: {
          id: 'razorpay',
          secret: encryptGatewaySecret('secret'),
          webhookSecret: encryptGatewaySecret('whsec_test')
        }
      }
    ])

    // Assign plans to users
    await tx.insert(subscriptionsTable).values([
      // {
      //   userId: user1Id,
      //   status: 'active',
      //   planId: plan2Id,
      //   currentPeriodStart: today,
      //   currentPeriodEnd: oneYearLater,
      //   paymentGatewayId: stripePgId,
      //   priceId: ultimatePlanUSDPriceId
      // },
      {
        userId: user2Id,
        status: 'active',
        planId: plan3Id,
        currentPeriodStart: today,
        currentPeriodEnd: oneYearLater,
        paymentGatewayId: razorpayPgId,
        priceId: ultimatePlanINRPriceId
      },
      {
        userId: superadmin1Id,
        status: 'active',
        planId: plan3Id,
        currentPeriodStart: today,
        currentPeriodEnd: oneYearLater,
        paymentGatewayId: razorpayPgId,
        priceId: ultimatePlanINRPriceId
      },
      {
        userId: superadmin2Id,
        status: 'active',
        planId: plan3Id,
        currentPeriodStart: today,
        currentPeriodEnd: oneYearLater,
        paymentGatewayId: razorpayPgId,
        priceId: ultimatePlanINRPriceId
      }
    ])

    // -------------------------------------------------------------------------
    // SECTION 2: Restaurants
    // -------------------------------------------------------------------------

    // Create two restaurants with different locale and tax setups.
    const restaurant1Id = restaurantsTable.id.defaultFn!()
    const restaurant2Id = restaurantsTable.id.defaultFn!()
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
        country: 'USA',
        currencyCode: 'USD',
        timezone: 'America/Los_Angeles',
        enableOrdering: true,
        enablePayment: false,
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
        postalCode: '54321',
        country: 'India',
        currencyCode: 'INR',
        timezone: 'Asia/Kolkata',
        enableOrdering: true,
        enablePayment: false,
        gstin: '27ABCDE1234F1Z5',
        pan: 'ABCDE1234F',
        logoUrl:
          'https://plus.unsplash.com/premium_photo-1684952851239-a9cc9567884e',
        ownerId: user2Id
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
      }
    ])

    // -------------------------------------------------------------------------
    // SECTION 3: Restaurant Tables
    // -------------------------------------------------------------------------

    // Seed a small table layout for dine-in scenarios.
    await tx.insert(restaurantTablesTable).values([
      {
        restaurantId: restaurant1Id,
        name: 'Table 1',
        slug: 'table-1',
        capacity: 4
      },
      {
        restaurantId: restaurant1Id,
        name: 'Table 2',
        slug: 'table-2',
        capacity: 2
      },
      {
        restaurantId: restaurant2Id,
        name: 'Table 1',
        slug: 'table-1',
        capacity: 6
      },
      {
        restaurantId: restaurant2Id,
        name: 'Table 2',
        slug: 'table-2',
        capacity: 3
      }
    ])

    // -------------------------------------------------------------------------
    // SECTION 4: Tax Configuration
    // -------------------------------------------------------------------------

    // Create one tax class per restaurant based on region/business rules.
    const salesTaxId = taxClassesTable.id.defaultFn!()
    const GST5Id = taxClassesTable.id.defaultFn!()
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
      }
    ])

    /**
     * Seed tax rates for each tax class:
     * - US restaurant: single Sales Tax rate
     * - Indian restaurant: CGST + SGST (intrastate), IGST (interstate)
     */
    await tx.insert(taxRatesTable).values([
      // {
      //   taxClassId: salesTaxId,
      //   name: 'CA Sales Tax',
      //   rate: '8.25',
      //   priority: 0
      // },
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
      }
    ])

    // -------------------------------------------------------------------------
    // SECTION 5: Menu Categories
    // -------------------------------------------------------------------------

    // Create menu groups for each restaurant.
    const menuCategory1Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory2Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory5Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory6Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory7Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory3Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory4Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory8Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory9Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory10Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory11Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory12Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory13Id = menuCategoriesTable.id.defaultFn!()
    await tx.insert(menuCategoriesTable).values([
      // Restaurant 1 categories
      {
        id: menuCategory1Id,
        name: 'Appetizers',
        restaurantId: restaurant1Id,
        sortOrder: 0
      },
      {
        id: menuCategory2Id,
        name: 'Main Courses',
        restaurantId: restaurant1Id,
        sortOrder: 1,
        imageUrl: 'https://images.unsplash.com/photo-1758384077164-c00b53cf718f'
      },
      {
        id: menuCategory5Id,
        name: 'Salads',
        restaurantId: restaurant1Id,
        sortOrder: 2
      },
      {
        id: menuCategory6Id,
        name: 'Pasta',
        restaurantId: restaurant1Id,
        sortOrder: 3
      },
      {
        id: menuCategory7Id,
        name: 'Desserts',
        restaurantId: restaurant1Id,
        sortOrder: 4
      },
      {
        id: menuCategory11Id,
        name: 'Sides',
        restaurantId: restaurant1Id,
        sortOrder: 5
      },
      {
        id: menuCategory12Id,
        name: 'Drinks',
        restaurantId: restaurant1Id,
        sortOrder: 6
      },
      // Restaurant 2 categories
      {
        id: menuCategory3Id,
        name: 'Desserts',
        restaurantId: restaurant2Id,
        sortOrder: 0
      },
      {
        id: menuCategory4Id,
        name: 'Beverages',
        restaurantId: restaurant2Id,
        sortOrder: 1,
        imageUrl: 'https://images.unsplash.com/photo-1523677011781-c91d1bbe2f9e'
      },
      {
        id: menuCategory8Id,
        name: 'Sundaes',
        restaurantId: restaurant2Id,
        sortOrder: 2
      },
      {
        id: menuCategory9Id,
        name: 'Shakes',
        restaurantId: restaurant2Id,
        sortOrder: 3
      },
      {
        id: menuCategory10Id,
        name: 'Snacks',
        restaurantId: restaurant2Id,
        sortOrder: 4
      },
      {
        id: menuCategory13Id,
        name: 'Waffles',
        restaurantId: restaurant2Id,
        sortOrder: 5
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
        id: menuItem7Id,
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
        id: menuItem8Id,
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
        id: menuItem2Id,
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
        id: menuItem3Id,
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
        id: menuItem9Id,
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
        id: menuItem10Id,
        restaurantId: restaurant1Id,
        name: 'Caesar Salad',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory5Id,
        description: 'Romaine, croutons, parmesan, and Caesar dressing',
        price: '9.49',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem11Id,
        restaurantId: restaurant1Id,
        name: 'Greek Salad',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory5Id,
        description: 'Cucumber, tomato, olives, feta, and oregano',
        price: '9.99',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem12Id,
        restaurantId: restaurant1Id,
        name: 'Penne Alfredo',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory6Id,
        description: 'Creamy Alfredo sauce with penne pasta',
        price: '13.49',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem13Id,
        restaurantId: restaurant1Id,
        name: 'Spaghetti Arrabbiata',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory6Id,
        description: 'Spicy tomato sauce with spaghetti',
        price: '12.99',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem14Id,
        restaurantId: restaurant1Id,
        name: 'Tiramisu',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory7Id,
        description: 'Coffee-soaked ladyfingers with mascarpone cream',
        price: '7.49',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem15Id,
        restaurantId: restaurant1Id,
        name: 'Chocolate Lava Cake',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory7Id,
        description: 'Warm chocolate cake with a molten center',
        price: '7.99',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem22Id,
        restaurantId: restaurant1Id,
        name: 'French Fries',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory11Id,
        description: 'Crispy golden fries with house seasoning',
        price: '3.99',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem23Id,
        restaurantId: restaurant1Id,
        name: 'Onion Rings',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory11Id,
        description: 'Battered onion rings served with dipping sauce',
        price: '4.49',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem24Id,
        restaurantId: restaurant1Id,
        name: 'Cola',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory12Id,
        description: 'Chilled cola served with ice',
        price: '2.49',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem25Id,
        restaurantId: restaurant1Id,
        name: 'Lemonade',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory12Id,
        description: 'Fresh lemonade with a hint of mint',
        price: '2.99',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      // Restaurant 2 menu items
      {
        id: menuItem4Id,
        restaurantId: restaurant2Id,
        name: 'Chocolate Ice Cream',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory3Id,
        description: 'Rich and creamy chocolate ice cream',
        price: '30',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem5Id,
        restaurantId: restaurant2Id,
        name: 'Vanilla Ice Cream',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory3Id,
        description: 'Classic vanilla ice cream made with real vanilla beans',
        price: '25',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem6Id,
        restaurantId: restaurant2Id,
        name: 'Mango Lassi',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory4Id,
        description: 'Refreshing mango yogurt drink with a hint of cardamom',
        price: '35',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem16Id,
        restaurantId: restaurant2Id,
        name: 'Cold Coffee',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory4Id,
        description: 'Chilled coffee blended with milk and ice',
        price: '60',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem17Id,
        restaurantId: restaurant2Id,
        name: 'Brownie Sundae',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory8Id,
        description:
          'Vanilla ice cream with brownie, chocolate sauce, and nuts',
        price: '120',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem18Id,
        restaurantId: restaurant2Id,
        name: 'Fruit Sundae',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory8Id,
        description: 'Assorted fruits with ice cream and honey',
        price: '110',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem19Id,
        restaurantId: restaurant2Id,
        name: 'Strawberry Milkshake',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory9Id,
        description: 'Strawberry shake topped with whipped cream',
        price: '90',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem20Id,
        restaurantId: restaurant2Id,
        name: 'Chocolate Milkshake',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory9Id,
        description: 'Chocolate shake blended with ice cream',
        price: '95',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem21Id,
        restaurantId: restaurant2Id,
        name: 'Samosa',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory10Id,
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
        url: 'https://images.unsplash.com/photo-1598023696416-0193a0bcd302',
        altText: 'Margherita Pizza'
      },
      {
        menuItemId: menuItem3Id,
        url: 'https://images.unsplash.com/photo-1692737580547-b45bb4a02356',
        altText: 'Pepperoni Pizza'
      },
      {
        menuItemId: menuItem4Id,
        url: 'https://images.unsplash.com/photo-1580915411954-282cb1b0d780',
        altText: 'Chocolate Ice Cream'
      },
      {
        menuItemId: menuItem5Id,
        url: 'https://images.unsplash.com/photo-1570197788417-0e82375c9371',
        altText: 'Vanilla Ice Cream'
      },
      {
        menuItemId: menuItem6Id,
        url: 'https://images.unsplash.com/photo-1623065422902-30a2d299bbe4',
        altText: 'Mango Lassi'
      }
    ])

    // -------------------------------------------------------------------------
    // SECTION 8: Add-on Groups and Add-ons
    // -------------------------------------------------------------------------

    // Create configuration groups used to customize selected items.
    const addOnGroup1Id = menuItemAddOnGroupsTable.id.defaultFn!()
    const addOnGroup2Id = menuItemAddOnGroupsTable.id.defaultFn!()
    await tx.insert(menuItemAddOnGroupsTable).values([
      {
        id: addOnGroup1Id,
        menuItemId: menuItem2Id,
        name: 'Extra Toppings'
      },
      {
        id: addOnGroup2Id,
        menuItemId: menuItem6Id,
        name: 'Size Options',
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
        name: 'Mushrooms',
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
      }
    ])
  })
}

// Execute the main seeding function and exit the process on completion
if (import.meta.main) main().then(() => process.exit())
