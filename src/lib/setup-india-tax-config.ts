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
      isDefault: true,
      isGST: true,
      includedInPrice: true,
      restaurantId
    },
    {
      id: GST18Id,
      name: 'GST 18%',
      isDefault: false,
      isGST: true,
      includedInPrice: true,
      restaurantId
    },
    {
      id: GST40Id,
      name: 'GST 40%',
      isDefault: false,
      isGST: true,
      includedInPrice: true,
      restaurantId
    }
  ])

  const validFrom = new Date()
  const validUntil = new Date('2099-07-20')

  await tx.insert(taxRatesTable).values([
    {
      taxClassId: GST5Id,
      name: 'CGST',
      rate: '2.5',
      priority: 0,
      validFrom,
      validUntil,
      isDefault: true,
      gstApplicableRule: 'intrastate'
    },
    {
      taxClassId: GST5Id,
      name: 'SGST',
      rate: '2.5',
      priority: 1,
      validFrom,
      validUntil,
      isDefault: true,
      gstApplicableRule: 'intrastate'
    },
    {
      taxClassId: GST5Id,
      name: 'IGST',
      rate: '5',
      priority: 0,
      validFrom,
      validUntil,
      gstApplicableRule: 'interstate'
    },
    {
      taxClassId: GST18Id,
      name: 'CGST',
      rate: '9',
      priority: 0,
      validFrom,
      validUntil,
      isDefault: true,
      gstApplicableRule: 'intrastate'
    },
    {
      taxClassId: GST18Id,
      name: 'SGST',
      rate: '9',
      priority: 1,
      validFrom,
      validUntil,
      isDefault: true,
      gstApplicableRule: 'intrastate'
    },
    {
      taxClassId: GST18Id,
      name: 'IGST',
      rate: '18',
      priority: 0,
      validFrom,
      validUntil,
      gstApplicableRule: 'interstate'
    },
    {
      taxClassId: GST40Id,
      name: 'CGST',
      rate: '20',
      priority: 0,
      validFrom,
      validUntil,
      isDefault: true,
      gstApplicableRule: 'intrastate'
    },
    {
      taxClassId: GST40Id,
      name: 'SGST',
      rate: '20',
      priority: 1,
      validFrom,
      validUntil,
      isDefault: true,
      gstApplicableRule: 'intrastate'
    },
    {
      taxClassId: GST40Id,
      name: 'IGST',
      rate: '40',
      priority: 0,
      validFrom,
      validUntil,
      gstApplicableRule: 'interstate'
    }
  ])

  return {
    GST5Id,
    GST18Id,
    GST40Id
  }
}
