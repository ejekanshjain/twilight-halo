/**
 * @fileoverview Drizzle ORM relationship definitions between database tables.
 *
 * Defines one-to-many and one-to-one relationships between entities.
 * These relations let queries load related rows via joins.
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
  feedbacksTable,
  guestSessionsTable,
  invoiceChargeTaxRatesTable,
  invoiceChargesTable,
  invoiceItemAddOnsTable,
  invoiceItemDiscountsTable,
  invoiceItemTaxRatesTable,
  invoiceItemsTable,
  invoiceOrdersTable,
  invoiceTaxSummaryTable,
  invoicesTable,
  menuCategoriesTable,
  menuItemAddOnGroupsTable,
  menuItemAddOnsTable,
  menuItemImagesTable,
  menuItemsTable,
  orderReviewsTable,
  paymentRefundsTable,
  paymentsTable,
  planPricesTable,
  plansTable,
  restaurantChargesTable,
  restaurantInvitationSendCountsTable,
  restaurantInvitationsTable,
  restaurantTableSessionsTable,
  restaurantTablesTable,
  restaurantThemeGenerationCountsTable,
  restaurantUsersTable,
  restaurantsTable,
  salesOrderChargeTaxRatesTable,
  salesOrderChargesTable,
  salesOrderItemAddOnsTable,
  salesOrderItemDiscountsTable,
  salesOrderItemTaxRatesTable,
  salesOrderItemsTable,
  salesOrdersTable,
  sessionsTable,
  subscriptionsTable,
  supportTicketMessagesTable,
  supportTicketsTable,
  taxClassesTable,
  taxRatesTable,
  userInvitationInviteCountsTable,
  userMenuImportCountsTable,
  userTrialCountsTable,
  usersTable
} from './schema'

export const usersRelations = relations(usersTable, ({ many, one }) => ({
  accounts: many(accountsTable),
  sessions: many(sessionsTable),
  ownedRestaurants: many(restaurantsTable),
  restaurantUsers: many(restaurantUsersTable),
  trialCount: one(userTrialCountsTable),
  menuImportCount: one(userMenuImportCountsTable),
  invitationInviteCount: one(userInvitationInviteCountsTable),
  issuedInvoices: many(invoicesTable, {
    relationName: 'invoiceIssuedBy'
  }),
  voidedInvoices: many(invoicesTable, {
    relationName: 'invoiceVoidedBy'
  }),
  recordedPayments: many(paymentsTable, {
    relationName: 'paymentRecordedBy'
  }),
  voidedPayments: many(paymentsTable, {
    relationName: 'paymentVoidedBy'
  }),
  cancelledSalesOrders: many(salesOrdersTable, {
    relationName: 'salesOrderCancelledBy'
  }),
  recordedPaymentRefunds: many(paymentRefundsTable, {
    relationName: 'paymentRefundRecordedBy'
  })
}))

export const userTrialCountsRelations = relations(
  userTrialCountsTable,
  ({ one }) => ({
    user: one(usersTable, {
      fields: [userTrialCountsTable.userId],
      references: [usersTable.id]
    })
  })
)

export const userMenuImportCountsRelations = relations(
  userMenuImportCountsTable,
  ({ one }) => ({
    user: one(usersTable, {
      fields: [userMenuImportCountsTable.userId],
      references: [usersTable.id]
    })
  })
)

export const userInvitationInviteCountsRelations = relations(
  userInvitationInviteCountsTable,
  ({ one }) => ({
    user: one(usersTable, {
      fields: [userInvitationInviteCountsTable.userId],
      references: [usersTable.id]
    })
  })
)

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
    themeGenerationCount: one(restaurantThemeGenerationCountsTable),
    invitationSendCount: one(restaurantInvitationSendCountsTable),
    subscriptions: many(subscriptionsTable),
    invitations: many(restaurantInvitationsTable),
    tables: many(restaurantTablesTable),
    taxClasses: many(taxClassesTable),
    charges: many(restaurantChargesTable),
    menuCategories: many(menuCategoriesTable),
    menuItems: many(menuItemsTable),
    tableSessions: many(restaurantTableSessionsTable),
    carts: many(cartsTable),
    salesOrders: many(salesOrdersTable),
    invoices: many(invoicesTable),
    payments: many(paymentsTable),
    feedbacks: many(feedbacksTable),
    reviews: many(orderReviewsTable)
  })
)

export const restaurantThemeGenerationCountsRelations = relations(
  restaurantThemeGenerationCountsTable,
  ({ one }) => ({
    restaurant: one(restaurantsTable, {
      fields: [restaurantThemeGenerationCountsTable.restaurantId],
      references: [restaurantsTable.id]
    })
  })
)

export const restaurantInvitationSendCountsRelations = relations(
  restaurantInvitationSendCountsTable,
  ({ one }) => ({
    restaurant: one(restaurantsTable, {
      fields: [restaurantInvitationSendCountsTable.restaurantId],
      references: [restaurantsTable.id]
    })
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
    salesOrders: many(salesOrdersTable),
    invoices: many(invoicesTable)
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
    salesOrderItems: many(salesOrderItemsTable),
    invoiceItems: many(invoiceItemsTable),
    charges: many(restaurantChargesTable),
    salesOrderCharges: many(salesOrderChargesTable),
    invoiceCharges: many(invoiceChargesTable)
  })
)

export const restaurantChargesRelations = relations(
  restaurantChargesTable,
  ({ one, many }) => ({
    restaurant: one(restaurantsTable, {
      fields: [restaurantChargesTable.restaurantId],
      references: [restaurantsTable.id]
    }),
    taxClass: one(taxClassesTable, {
      fields: [restaurantChargesTable.taxClassId],
      references: [taxClassesTable.id]
    }),
    salesOrderCharges: many(salesOrderChargesTable),
    invoiceCharges: many(invoiceChargesTable)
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
    salesOrders: many(salesOrdersTable),
    invoices: many(invoicesTable)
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
    cancelledBy: one(usersTable, {
      fields: [salesOrdersTable.cancelledByUserId],
      references: [usersTable.id],
      relationName: 'salesOrderCancelledBy'
    }),
    items: many(salesOrderItemsTable),
    charges: many(salesOrderChargesTable),
    invoiceOrders: many(invoiceOrdersTable),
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
  session: one(restaurantTableSessionsTable, {
    fields: [invoicesTable.sessionId],
    references: [restaurantTableSessionsTable.id]
  }),
  table: one(restaurantTablesTable, {
    fields: [invoicesTable.tableId],
    references: [restaurantTablesTable.id]
  }),
  issuedBy: one(usersTable, {
    fields: [invoicesTable.issuedByUserId],
    references: [usersTable.id],
    relationName: 'invoiceIssuedBy'
  }),
  voidedBy: one(usersTable, {
    fields: [invoicesTable.voidedByUserId],
    references: [usersTable.id],
    relationName: 'invoiceVoidedBy'
  }),
  orders: many(invoiceOrdersTable),
  items: many(invoiceItemsTable),
  charges: many(invoiceChargesTable),
  taxSummary: many(invoiceTaxSummaryTable),
  payments: many(paymentsTable)
}))

export const salesOrderChargesRelations = relations(
  salesOrderChargesTable,
  ({ one, many }) => ({
    salesOrder: one(salesOrdersTable, {
      fields: [salesOrderChargesTable.salesOrderId],
      references: [salesOrdersTable.id]
    }),
    charge: one(restaurantChargesTable, {
      fields: [salesOrderChargesTable.chargeId],
      references: [restaurantChargesTable.id]
    }),
    taxClass: one(taxClassesTable, {
      fields: [salesOrderChargesTable.taxClassId],
      references: [taxClassesTable.id]
    }),
    taxRates: many(salesOrderChargeTaxRatesTable),
    invoiceCharges: many(invoiceChargesTable)
  })
)

export const salesOrderChargeTaxRatesRelations = relations(
  salesOrderChargeTaxRatesTable,
  ({ one }) => ({
    salesOrderCharge: one(salesOrderChargesTable, {
      fields: [salesOrderChargeTaxRatesTable.salesOrderChargeId],
      references: [salesOrderChargesTable.id]
    })
  })
)

export const invoiceChargesRelations = relations(
  invoiceChargesTable,
  ({ one, many }) => ({
    invoice: one(invoicesTable, {
      fields: [invoiceChargesTable.invoiceId],
      references: [invoicesTable.id]
    }),
    salesOrderCharge: one(salesOrderChargesTable, {
      fields: [invoiceChargesTable.salesOrderChargeId],
      references: [salesOrderChargesTable.id]
    }),
    salesOrder: one(salesOrdersTable, {
      fields: [invoiceChargesTable.salesOrderId],
      references: [salesOrdersTable.id]
    }),
    charge: one(restaurantChargesTable, {
      fields: [invoiceChargesTable.chargeId],
      references: [restaurantChargesTable.id]
    }),
    taxClass: one(taxClassesTable, {
      fields: [invoiceChargesTable.taxClassId],
      references: [taxClassesTable.id]
    }),
    taxRates: many(invoiceChargeTaxRatesTable)
  })
)

export const invoiceChargeTaxRatesRelations = relations(
  invoiceChargeTaxRatesTable,
  ({ one }) => ({
    invoiceCharge: one(invoiceChargesTable, {
      fields: [invoiceChargeTaxRatesTable.invoiceChargeId],
      references: [invoiceChargesTable.id]
    })
  })
)

export const invoiceTaxSummaryRelations = relations(
  invoiceTaxSummaryTable,
  ({ one }) => ({
    invoice: one(invoicesTable, {
      fields: [invoiceTaxSummaryTable.invoiceId],
      references: [invoicesTable.id]
    })
  })
)

export const invoiceOrdersRelations = relations(
  invoiceOrdersTable,
  ({ one }) => ({
    invoice: one(invoicesTable, {
      fields: [invoiceOrdersTable.invoiceId],
      references: [invoicesTable.id]
    }),
    salesOrder: one(salesOrdersTable, {
      fields: [invoiceOrdersTable.salesOrderId],
      references: [salesOrdersTable.id]
    })
  })
)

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

export const paymentsRelations = relations(paymentsTable, ({ one, many }) => ({
  restaurant: one(restaurantsTable, {
    fields: [paymentsTable.restaurantId],
    references: [restaurantsTable.id]
  }),
  invoice: one(invoicesTable, {
    fields: [paymentsTable.invoiceId],
    references: [invoicesTable.id]
  }),
  recordedBy: one(usersTable, {
    fields: [paymentsTable.recordedByUserId],
    references: [usersTable.id],
    relationName: 'paymentRecordedBy'
  }),
  voidedBy: one(usersTable, {
    fields: [paymentsTable.voidedByUserId],
    references: [usersTable.id],
    relationName: 'paymentVoidedBy'
  }),
  refunds: many(paymentRefundsTable)
}))

export const paymentRefundsRelations = relations(
  paymentRefundsTable,
  ({ one }) => ({
    payment: one(paymentsTable, {
      fields: [paymentRefundsTable.paymentId],
      references: [paymentsTable.id]
    }),
    recordedBy: one(usersTable, {
      fields: [paymentRefundsTable.recordedByUserId],
      references: [usersTable.id],
      relationName: 'paymentRefundRecordedBy'
    })
  })
)

export const plansRelations = relations(plansTable, ({ many }) => ({
  prices: many(planPricesTable),
  assignments: many(subscriptionsTable)
}))

export const planPricesRelations = relations(planPricesTable, ({ one }) => ({
  plan: one(plansTable, {
    fields: [planPricesTable.planId],
    references: [plansTable.id]
  })
}))

export const subscriptionsRelations = relations(
  subscriptionsTable,
  ({ one }) => ({
    restaurant: one(restaurantsTable, {
      fields: [subscriptionsTable.restaurantId],
      references: [restaurantsTable.id]
    }),
    plan: one(plansTable, {
      fields: [subscriptionsTable.planId],
      references: [plansTable.id]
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
