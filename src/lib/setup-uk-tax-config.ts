import 'server-only'

import { DbTx } from '~/db'
import { taxClassesTable, taxRatesTable } from '~/db/schema'

/** Seeds inclusive VAT 20% (default) and a 0% class for a UK restaurant. */
export const setupUkTaxConfig = async (tx: DbTx, restaurantId: string) => {
  const VAT20Id = taxClassesTable.id.defaultFn!()
  const zeroRateId = taxClassesTable.id.defaultFn!()
  await tx.insert(taxClassesTable).values([
    {
      id: VAT20Id,
      name: 'VAT 20%',
      includedInPrice: true,
      restaurantId,
      isDefault: true
    },
    {
      id: zeroRateId,
      name: 'Zero rate',
      includedInPrice: true,
      restaurantId,
      isDefault: false
    }
  ])

  await tx.insert(taxRatesTable).values([
    {
      taxClassId: VAT20Id,
      name: 'VAT',
      rate: '20',
      priority: 0
    },
    {
      taxClassId: zeroRateId,
      name: 'VAT',
      rate: '0',
      priority: 0
    }
  ])

  return {
    VAT20Id,
    zeroRateId
  }
}
