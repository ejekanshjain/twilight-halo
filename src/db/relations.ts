/**
 * @fileoverview Drizzle ORM relationship definitions between database tables.
 *
 * Defines one-to-many and one-to-one relationships between entities.
 * These relations enable convenient loading of related data via joins.
 *
 * **Pattern:**
 * - Use `many()` for one-to-many relationships
 * - Use `one()` for one-to-one or many-to-one relationships
 * - Define both directions for better queryability
 *
 * @module db/relations
 * @see https://orm.drizzle.team/docs/rqb
 */

import { relations } from 'drizzle-orm'
import {
  accountsTable,
  cartItemAddOnsTable,
  cartItemsTable,
  cartsTable,
  checkoutItemAddOnsTable,
  checkoutItemDiscountsTable,
  checkoutItemTaxRatesTable,
  checkoutItemsTable,
  checkoutsTable,
  feedbacksTable,
  guestSessionsTable,
  invoiceItemAddOnsTable,
  invoiceItemDiscountsTable,
  invoiceItemTaxRatesTable,
  invoiceItemsTable,
  invoicesTable,
  menuCategoriesTable,
  menuItemAddOnGroupsTable,
  menuItemAddOnsTable,
  menuItemImagesTable,
  menuItemsTable,
  orderReviewsTable,
  paymentGatewaysTable,
  paymentsTable,
  planPricesTable,
  plansTable,
  restaurantInvitationsTable,
  restaurantTableSessionsTable,
  restaurantTablesTable,
  restaurantUsersTable,
  restaurantsTable,
  salesOrderItemAddOnsTable,
  salesOrderItemDiscountsTable,
  salesOrderItemTaxRatesTable,
  salesOrderItemsTable,
  salesOrdersTable,
  sessionsTable,
  subscriptionInvoicesTable,
  subscriptionsTable,
  supportTicketMessagesTable,
  supportTicketsTable,
  taxClassesTable,
  taxRatesTable,
  usersTable
} from './schema'

export const usersRelations = relations(usersTable, ({ many }) => ({
  accounts: many(accountsTable),
  sessions: many(sessionsTable),
  ownedRestaurants: many(restaurantsTable),
  restaurantUsers: many(restaurantUsersTable),
  subscriptions: many(subscriptionsTable),
  subscriptionInvoices: many(subscriptionInvoicesTable)
}))

export const accountsRelations = relations(accountsTable, ({ one }) => ({
  user: one(usersTable, {
    fields: [accountsTable.userId],
    references: [usersTable.id]
  })
}))

export const sessionsRelations = relations(sessionsTable, ({ one }) => ({
  user: one(usersTable, {
    fields: [sessionsTable.userId],
    references: [usersTable.id]
  })
}))

export const restaurantsRelations = relations(
  restaurantsTable,
  ({ one, many }) => ({
    owner: one(usersTable, {
      fields: [restaurantsTable.ownerId],
      references: [usersTable.id]
    }),
    users: many(restaurantUsersTable),
    invitations: many(restaurantInvitationsTable),
    tables: many(restaurantTablesTable),
    paymentGateways: many(paymentGatewaysTable),
    taxClasses: many(taxClassesTable),
    menuCategories: many(menuCategoriesTable),
    menuItems: many(menuItemsTable),
    tableSessions: many(restaurantTableSessionsTable),
    carts: many(cartsTable),
    checkouts: many(checkoutsTable),
    salesOrders: many(salesOrdersTable),
    invoices: many(invoicesTable),
    payments: many(paymentsTable),
    feedbacks: many(feedbacksTable),
    reviews: many(orderReviewsTable)
  })
)

export const feedbacksRelations = relations(feedbacksTable, ({ one }) => ({
  user: one(usersTable, {
    fields: [feedbacksTable.userId],
    references: [usersTable.id]
  }),
  restaurant: one(restaurantsTable, {
    fields: [feedbacksTable.restaurantId],
    references: [restaurantsTable.id]
  })
}))

export const restaurantUsersRelations = relations(
  restaurantUsersTable,
  ({ one }) => ({
    restaurant: one(restaurantsTable, {
      fields: [restaurantUsersTable.restaurantId],
      references: [restaurantsTable.id]
    }),
    user: one(usersTable, {
      fields: [restaurantUsersTable.userId],
      references: [usersTable.id]
    })
  })
)

export const restaurantInvitationsRelations = relations(
  restaurantInvitationsTable,
  ({ one }) => ({
    restaurant: one(restaurantsTable, {
      fields: [restaurantInvitationsTable.restaurantId],
      references: [restaurantsTable.id]
    }),
    invitedBy: one(usersTable, {
      fields: [restaurantInvitationsTable.invitedById],
      references: [usersTable.id]
    }),
    acceptedBy: one(usersTable, {
      fields: [restaurantInvitationsTable.acceptedById],
      references: [usersTable.id]
    })
  })
)

export const restaurantTablesRelations = relations(
  restaurantTablesTable,
  ({ one, many }) => ({
    restaurant: one(restaurantsTable, {
      fields: [restaurantTablesTable.restaurantId],
      references: [restaurantsTable.id]
    }),
    sessions: many(restaurantTableSessionsTable),
    carts: many(cartsTable),
    checkouts: many(checkoutsTable),
    salesOrders: many(salesOrdersTable),
    invoices: many(invoicesTable)
  })
)

export const paymentGatewaysRelations = relations(
  paymentGatewaysTable,
  ({ one, many }) => ({
    restaurant: one(restaurantsTable, {
      fields: [paymentGatewaysTable.restaurantId],
      references: [restaurantsTable.id]
    }),
    checkouts: many(checkoutsTable),
    subscriptions: many(subscriptionsTable),
    subscriptionInvoices: many(subscriptionInvoicesTable)
  })
)

export const taxClassesRelations = relations(
  taxClassesTable,
  ({ one, many }) => ({
    restaurant: one(restaurantsTable, {
      fields: [taxClassesTable.restaurantId],
      references: [restaurantsTable.id]
    }),
    rates: many(taxRatesTable),
    menuItems: many(menuItemsTable),
    checkoutItems: many(checkoutItemsTable),
    salesOrderItems: many(salesOrderItemsTable),
    invoiceItems: many(invoiceItemsTable)
  })
)

export const taxRatesRelations = relations(taxRatesTable, ({ one }) => ({
  taxClass: one(taxClassesTable, {
    fields: [taxRatesTable.taxClassId],
    references: [taxClassesTable.id]
  })
}))

export const menuCategoriesRelations = relations(
  menuCategoriesTable,
  ({ one, many }) => ({
    restaurant: one(restaurantsTable, {
      fields: [menuCategoriesTable.restaurantId],
      references: [restaurantsTable.id]
    }),
    menuItems: many(menuItemsTable)
  })
)

export const menuItemsRelations = relations(
  menuItemsTable,
  ({ one, many }) => ({
    restaurant: one(restaurantsTable, {
      fields: [menuItemsTable.restaurantId],
      references: [restaurantsTable.id]
    }),
    category: one(menuCategoriesTable, {
      fields: [menuItemsTable.categoryId],
      references: [menuCategoriesTable.id]
    }),
    taxClass: one(taxClassesTable, {
      fields: [menuItemsTable.taxClassId],
      references: [taxClassesTable.id]
    }),
    images: many(menuItemImagesTable),
    addOnGroups: many(menuItemAddOnGroupsTable),
    cartItems: many(cartItemsTable),
    checkoutItems: many(checkoutItemsTable),
    salesOrderItems: many(salesOrderItemsTable),
    invoiceItems: many(invoiceItemsTable)
  })
)

export const menuItemImagesRelations = relations(
  menuItemImagesTable,
  ({ one }) => ({
    menuItem: one(menuItemsTable, {
      fields: [menuItemImagesTable.menuItemId],
      references: [menuItemsTable.id]
    })
  })
)

export const menuItemAddOnGroupsRelations = relations(
  menuItemAddOnGroupsTable,
  ({ one, many }) => ({
    menuItem: one(menuItemsTable, {
      fields: [menuItemAddOnGroupsTable.menuItemId],
      references: [menuItemsTable.id]
    }),
    addOns: many(menuItemAddOnsTable)
  })
)

export const menuItemAddOnsRelations = relations(
  menuItemAddOnsTable,
  ({ one, many }) => ({
    group: one(menuItemAddOnGroupsTable, {
      fields: [menuItemAddOnsTable.groupId],
      references: [menuItemAddOnGroupsTable.id]
    }),
    cartItemAddOns: many(cartItemAddOnsTable),
    checkoutItemAddOns: many(checkoutItemAddOnsTable),
    salesOrderItemAddOns: many(salesOrderItemAddOnsTable),
    invoiceItemAddOns: many(invoiceItemAddOnsTable)
  })
)

export const guestSessionsRelations = relations(
  guestSessionsTable,
  ({ many }) => ({
    tableSessions: many(restaurantTableSessionsTable),
    carts: many(cartsTable)
  })
)

export const restaurantTableSessionsRelations = relations(
  restaurantTableSessionsTable,
  ({ one, many }) => ({
    restaurant: one(restaurantsTable, {
      fields: [restaurantTableSessionsTable.restaurantId],
      references: [restaurantsTable.id]
    }),
    table: one(restaurantTablesTable, {
      fields: [restaurantTableSessionsTable.tableId],
      references: [restaurantTablesTable.id]
    }),
    guestSession: one(guestSessionsTable, {
      fields: [restaurantTableSessionsTable.guestSessionId],
      references: [guestSessionsTable.id]
    }),
    salesOrders: many(salesOrdersTable)
  })
)

export const cartsRelations = relations(cartsTable, ({ one, many }) => ({
  restaurant: one(restaurantsTable, {
    fields: [cartsTable.restaurantId],
    references: [restaurantsTable.id]
  }),
  table: one(restaurantTablesTable, {
    fields: [cartsTable.tableId],
    references: [restaurantTablesTable.id]
  }),
  guestSessions: one(guestSessionsTable, {
    fields: [cartsTable.guestSessionId],
    references: [guestSessionsTable.id]
  }),
  items: many(cartItemsTable)
}))

export const cartItemsRelations = relations(
  cartItemsTable,
  ({ one, many }) => ({
    cart: one(cartsTable, {
      fields: [cartItemsTable.cartId],
      references: [cartsTable.id]
    }),
    menuItem: one(menuItemsTable, {
      fields: [cartItemsTable.menuItemId],
      references: [menuItemsTable.id]
    }),
    addOns: many(cartItemAddOnsTable)
  })
)

export const cartItemAddOnsRelations = relations(
  cartItemAddOnsTable,
  ({ one }) => ({
    cartItem: one(cartItemsTable, {
      fields: [cartItemAddOnsTable.cartItemId],
      references: [cartItemsTable.id]
    }),
    addOn: one(menuItemAddOnsTable, {
      fields: [cartItemAddOnsTable.addOnId],
      references: [menuItemAddOnsTable.id]
    })
  })
)

export const checkoutsRelations = relations(
  checkoutsTable,
  ({ one, many }) => ({
    restaurant: one(restaurantsTable, {
      fields: [checkoutsTable.restaurantId],
      references: [restaurantsTable.id]
    }),
    table: one(restaurantTablesTable, {
      fields: [checkoutsTable.tableId],
      references: [restaurantTablesTable.id]
    }),
    paymentGateway: one(paymentGatewaysTable, {
      fields: [checkoutsTable.paymentGatewayId],
      references: [paymentGatewaysTable.id]
    }),
    items: many(checkoutItemsTable),
    salesOrders: many(salesOrdersTable),
    payments: many(paymentsTable)
  })
)

export const checkoutItemsRelations = relations(
  checkoutItemsTable,
  ({ one, many }) => ({
    checkout: one(checkoutsTable, {
      fields: [checkoutItemsTable.checkoutId],
      references: [checkoutsTable.id]
    }),
    menuItem: one(menuItemsTable, {
      fields: [checkoutItemsTable.menuItemId],
      references: [menuItemsTable.id]
    }),
    taxClass: one(taxClassesTable, {
      fields: [checkoutItemsTable.taxClassId],
      references: [taxClassesTable.id]
    }),
    addOns: many(checkoutItemAddOnsTable),
    discounts: many(checkoutItemDiscountsTable),
    taxRates: many(checkoutItemTaxRatesTable)
  })
)

export const checkoutItemAddOnsRelations = relations(
  checkoutItemAddOnsTable,
  ({ one }) => ({
    checkoutItem: one(checkoutItemsTable, {
      fields: [checkoutItemAddOnsTable.checkoutItemId],
      references: [checkoutItemsTable.id]
    }),
    addOn: one(menuItemAddOnsTable, {
      fields: [checkoutItemAddOnsTable.addOnId],
      references: [menuItemAddOnsTable.id]
    })
  })
)

export const checkoutItemDiscountsRelations = relations(
  checkoutItemDiscountsTable,
  ({ one }) => ({
    checkoutItem: one(checkoutItemsTable, {
      fields: [checkoutItemDiscountsTable.checkoutItemId],
      references: [checkoutItemsTable.id]
    })
  })
)

export const checkoutItemTaxRatesRelations = relations(
  checkoutItemTaxRatesTable,
  ({ one }) => ({
    checkoutItem: one(checkoutItemsTable, {
      fields: [checkoutItemTaxRatesTable.checkoutItemId],
      references: [checkoutItemsTable.id]
    })
  })
)

export const salesOrdersRelations = relations(
  salesOrdersTable,
  ({ one, many }) => ({
    restaurant: one(restaurantsTable, {
      fields: [salesOrdersTable.restaurantId],
      references: [restaurantsTable.id]
    }),
    table: one(restaurantTablesTable, {
      fields: [salesOrdersTable.tableId],
      references: [restaurantTablesTable.id]
    }),
    session: one(restaurantTableSessionsTable, {
      fields: [salesOrdersTable.sessionId],
      references: [restaurantTableSessionsTable.id]
    }),
    checkout: one(checkoutsTable, {
      fields: [salesOrdersTable.checkoutId],
      references: [checkoutsTable.id]
    }),
    items: many(salesOrderItemsTable),
    invoices: many(invoicesTable),
    review: one(orderReviewsTable)
  })
)

export const orderReviewsRelations = relations(
  orderReviewsTable,
  ({ one }) => ({
    salesOrder: one(salesOrdersTable, {
      fields: [orderReviewsTable.salesOrderId],
      references: [salesOrdersTable.id]
    }),
    restaurant: one(restaurantsTable, {
      fields: [orderReviewsTable.restaurantId],
      references: [restaurantsTable.id]
    })
  })
)

export const salesOrderItemsRelations = relations(
  salesOrderItemsTable,
  ({ one, many }) => ({
    salesOrder: one(salesOrdersTable, {
      fields: [salesOrderItemsTable.salesOrderId],
      references: [salesOrdersTable.id]
    }),
    menuItem: one(menuItemsTable, {
      fields: [salesOrderItemsTable.menuItemId],
      references: [menuItemsTable.id]
    }),
    taxClass: one(taxClassesTable, {
      fields: [salesOrderItemsTable.taxClassId],
      references: [taxClassesTable.id]
    }),
    addOns: many(salesOrderItemAddOnsTable),
    discounts: many(salesOrderItemDiscountsTable),
    taxRates: many(salesOrderItemTaxRatesTable),
    invoiceItems: many(invoiceItemsTable)
  })
)

export const salesOrderItemAddOnsRelations = relations(
  salesOrderItemAddOnsTable,
  ({ one }) => ({
    salesOrderItem: one(salesOrderItemsTable, {
      fields: [salesOrderItemAddOnsTable.salesOrderItemId],
      references: [salesOrderItemsTable.id]
    }),
    addOn: one(menuItemAddOnsTable, {
      fields: [salesOrderItemAddOnsTable.addOnId],
      references: [menuItemAddOnsTable.id]
    })
  })
)

export const salesOrderItemDiscountsRelations = relations(
  salesOrderItemDiscountsTable,
  ({ one }) => ({
    salesOrderItem: one(salesOrderItemsTable, {
      fields: [salesOrderItemDiscountsTable.salesOrderItemId],
      references: [salesOrderItemsTable.id]
    })
  })
)

export const salesOrderItemTaxRatesRelations = relations(
  salesOrderItemTaxRatesTable,
  ({ one }) => ({
    salesOrderItem: one(salesOrderItemsTable, {
      fields: [salesOrderItemTaxRatesTable.salesOrderItemId],
      references: [salesOrderItemsTable.id]
    })
  })
)

export const invoicesRelations = relations(invoicesTable, ({ one, many }) => ({
  restaurant: one(restaurantsTable, {
    fields: [invoicesTable.restaurantId],
    references: [restaurantsTable.id]
  }),
  table: one(restaurantTablesTable, {
    fields: [invoicesTable.tableId],
    references: [restaurantTablesTable.id]
  }),
  salesOrder: one(salesOrdersTable, {
    fields: [invoicesTable.salesOrderId],
    references: [salesOrdersTable.id]
  }),
  items: many(invoiceItemsTable),
  payments: many(paymentsTable)
}))

export const invoiceItemsRelations = relations(
  invoiceItemsTable,
  ({ one, many }) => ({
    invoice: one(invoicesTable, {
      fields: [invoiceItemsTable.invoiceId],
      references: [invoicesTable.id]
    }),
    salesOrderItem: one(salesOrderItemsTable, {
      fields: [invoiceItemsTable.salesOrderItemId],
      references: [salesOrderItemsTable.id]
    }),
    menuItem: one(menuItemsTable, {
      fields: [invoiceItemsTable.menuItemId],
      references: [menuItemsTable.id]
    }),
    taxClass: one(taxClassesTable, {
      fields: [invoiceItemsTable.taxClassId],
      references: [taxClassesTable.id]
    }),
    addOns: many(invoiceItemAddOnsTable),
    discounts: many(invoiceItemDiscountsTable),
    taxRates: many(invoiceItemTaxRatesTable)
  })
)

export const invoiceItemAddOnsRelations = relations(
  invoiceItemAddOnsTable,
  ({ one }) => ({
    invoiceItem: one(invoiceItemsTable, {
      fields: [invoiceItemAddOnsTable.invoiceItemId],
      references: [invoiceItemsTable.id]
    }),
    addOn: one(menuItemAddOnsTable, {
      fields: [invoiceItemAddOnsTable.addOnId],
      references: [menuItemAddOnsTable.id]
    })
  })
)

export const invoiceItemDiscountsRelations = relations(
  invoiceItemDiscountsTable,
  ({ one }) => ({
    invoiceItem: one(invoiceItemsTable, {
      fields: [invoiceItemDiscountsTable.invoiceItemId],
      references: [invoiceItemsTable.id]
    })
  })
)

export const invoiceItemTaxRatesRelations = relations(
  invoiceItemTaxRatesTable,
  ({ one }) => ({
    invoiceItem: one(invoiceItemsTable, {
      fields: [invoiceItemTaxRatesTable.invoiceItemId],
      references: [invoiceItemsTable.id]
    })
  })
)

export const paymentsRelations = relations(paymentsTable, ({ one }) => ({
  restaurant: one(restaurantsTable, {
    fields: [paymentsTable.restaurantId],
    references: [restaurantsTable.id]
  }),
  checkout: one(checkoutsTable, {
    fields: [paymentsTable.checkoutId],
    references: [checkoutsTable.id]
  }),
  invoice: one(invoicesTable, {
    fields: [paymentsTable.invoiceId],
    references: [invoicesTable.id]
  })
}))

export const plansRelations = relations(plansTable, ({ many }) => ({
  prices: many(planPricesTable),
  subscriptions: many(subscriptionsTable),
  subscriptionInvoices: many(subscriptionInvoicesTable)
}))

export const planPricesRelations = relations(
  planPricesTable,
  ({ one, many }) => ({
    plan: one(plansTable, {
      fields: [planPricesTable.planId],
      references: [plansTable.id]
    }),
    subscriptions: many(subscriptionsTable),
    subscriptionInvoices: many(subscriptionInvoicesTable)
  })
)

export const subscriptionsRelations = relations(
  subscriptionsTable,
  ({ one, many }) => ({
    user: one(usersTable, {
      fields: [subscriptionsTable.userId],
      references: [usersTable.id]
    }),
    paymentGateway: one(paymentGatewaysTable, {
      fields: [subscriptionsTable.paymentGatewayId],
      references: [paymentGatewaysTable.id]
    }),
    plan: one(plansTable, {
      fields: [subscriptionsTable.planId],
      references: [plansTable.id]
    }),
    price: one(planPricesTable, {
      fields: [subscriptionsTable.priceId],
      references: [planPricesTable.id]
    }),
    invoices: many(subscriptionInvoicesTable)
  })
)

export const subscriptionInvoicesRelations = relations(
  subscriptionInvoicesTable,
  ({ one }) => ({
    subscription: one(subscriptionsTable, {
      fields: [subscriptionInvoicesTable.subscriptionId],
      references: [subscriptionsTable.id]
    }),
    user: one(usersTable, {
      fields: [subscriptionInvoicesTable.userId],
      references: [usersTable.id]
    }),
    paymentGateway: one(paymentGatewaysTable, {
      fields: [subscriptionInvoicesTable.paymentGatewayId],
      references: [paymentGatewaysTable.id]
    }),
    plan: one(plansTable, {
      fields: [subscriptionInvoicesTable.planId],
      references: [plansTable.id]
    }),
    price: one(planPricesTable, {
      fields: [subscriptionInvoicesTable.priceId],
      references: [planPricesTable.id]
    })
  })
)

export const supportTicketsRelations = relations(
  supportTicketsTable,
  ({ one, many }) => ({
    user: one(usersTable, {
      fields: [supportTicketsTable.userId],
      references: [usersTable.id]
    }),
    messages: many(supportTicketMessagesTable)
  })
)

export const supportTicketMessagesRelations = relations(
  supportTicketMessagesTable,
  ({ one }) => ({
    ticket: one(supportTicketsTable, {
      fields: [supportTicketMessagesTable.ticketId],
      references: [supportTicketsTable.id]
    }),
    user: one(usersTable, {
      fields: [supportTicketMessagesTable.userId],
      references: [usersTable.id]
    })
  })
)
