import 'server-only'

import { DbTx } from '~/db'
import { taxClassesTable, taxRatesTable } from '~/db/schema'

export const setupIndiaTaxConfig = async (tx: DbTx, restaurantId: string) => {
  const GST5Id = taxClassesTable.id.defaultFn!()
  const GST18Id = taxClassesTable.id.defaultFn!()
  const GST40Id = taxClassesTable.id.defaultFn!()
  await tx.insert(taxClassesTable).values([
    {
      id: GST5Id,
      name: 'GST 5%',
      includedInPrice: true,
      restaurantId,
      isDefault: true
    },
    {
      id: GST18Id,
      name: 'GST 18%',
      isDefault: false,
      includedInPrice: true,
      restaurantId
    },
    {
      id: GST40Id,
      name: 'GST 40%',
      isDefault: false,
      includedInPrice: true,
      restaurantId
    }
  ])

  await tx.insert(taxRatesTable).values([
    {
      taxClassId: GST5Id,
      name: 'CGST',
      rate: '2.5',
      priority: 0
    },
    {
      taxClassId: GST5Id,
      name: 'SGST',
      rate: '2.5',
      priority: 1
    },
    {
      taxClassId: GST18Id,
      name: 'CGST',
      rate: '9',
      priority: 0
    },
    {
      taxClassId: GST18Id,
      name: 'SGST',
      rate: '9',
      priority: 1
    },
    {
      taxClassId: GST40Id,
      name: 'CGST',
      rate: '20',
      priority: 0
    },
    {
      taxClassId: GST40Id,
      name: 'SGST',
      rate: '20',
      priority: 1
    }
  ])

  return {
    GST5Id,
    GST18Id,
    GST40Id
  }
}
