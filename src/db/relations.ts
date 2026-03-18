import { relations } from 'drizzle-orm'
import {
  accountsTable,
  cartItemAddOnsTable,
  cartItemsTable,
  cartsTable,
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
  paymentGatewaysTable,
  paymentsTable,
  restaurantTablesTable,
  restaurantUsersTable,
  restaurantsTable,
  salesOrderItemAddOnsTable,
  salesOrderItemDiscountsTable,
  salesOrderItemTaxRatesTable,
  salesOrderItemsTable,
  salesOrdersTable,
  sessionsTable,
  taxClassesTable,
  taxRatesTable,
  usersTable
} from './schema'

export const usersRelations = relations(usersTable, ({ many }) => ({
  accounts: many(accountsTable),
  sessions: many(sessionsTable),
  restaurantUsers: many(restaurantUsersTable)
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

export const restaurantsRelations = relations(restaurantsTable, ({ many }) => ({
  users: many(restaurantUsersTable),
  tables: many(restaurantTablesTable),
  paymentGateways: many(paymentGatewaysTable),
  taxClasses: many(taxClassesTable),
  menuCategories: many(menuCategoriesTable),
  menuItems: many(menuItemsTable),
  carts: many(cartsTable),
  salesOrders: many(salesOrdersTable),
  invoices: many(invoicesTable)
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

export const restaurantTablesRelations = relations(
  restaurantTablesTable,
  ({ one, many }) => ({
    restaurant: one(restaurantsTable, {
      fields: [restaurantTablesTable.restaurantId],
      references: [restaurantsTable.id]
    }),
    carts: many(cartsTable),
    salesOrders: many(salesOrdersTable),
    invoices: many(invoicesTable)
  })
)

export const paymentGatewaysRelations = relations(
  paymentGatewaysTable,
  ({ one }) => ({
    restaurant: one(restaurantsTable, {
      fields: [paymentGatewaysTable.restaurantId],
      references: [restaurantsTable.id]
    })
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
    menuItems: many(menuItemsTable)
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
    salesOrderItems: many(salesOrderItemsTable)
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
  ({ one }) => ({
    group: one(menuItemAddOnGroupsTable, {
      fields: [menuItemAddOnsTable.groupId],
      references: [menuItemAddOnGroupsTable.id]
    })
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
    items: many(salesOrderItemsTable),
    invoices: many(invoicesTable)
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
    taxRates: many(salesOrderItemTaxRatesTable)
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
  invoice: one(invoicesTable, {
    fields: [paymentsTable.invoiceId],
    references: [invoicesTable.id]
  })
}))
