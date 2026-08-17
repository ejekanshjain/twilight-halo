import { createId } from '@paralleldrive/cuid2'
import { afterEach, describe, expect, test } from 'bun:test'
import { db } from '~/db'
import { planPricesTable, plansTable } from '~/db/schema'
import { getPublicPlans } from '~/lib/public-pricing'
import { Fixtures } from '../helpers'

describe('getPublicPlans', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('returns the currently effective price when older and future rows exist', async () => {
    const s = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
    const [plan] = await db
      .insert(plansTable)
      .values({
        id: `plan_${createId()}`,
        name: `Pricing Probe ${s}`,
        code: `probe_${s}`,
        description: 'probe',
        isActive: true,
        hidden: false,
        trial: false,
        popular: false,
        sortOrder: 99,
        maxTables: -1,
        maxMenuItems: 10,
        maxStaffUsers: 2,
        maxOrdersPerMonth: 100,
        maxStorageMb: 250,
        enableTheme: false,
        enableOrdering: true,
        enableInvoicing: false,
        enablePayments: false
      })
      .returning()
    if (!plan) throw new Error('Failed to seed plan')
    fx.trackPlan(plan.id)

    const past = new Date('2020-01-01T00:00:00.000Z')
    const current = new Date('2024-01-01T00:00:00.000Z')
    const future = new Date('2099-01-01T00:00:00.000Z')

    await db.insert(planPricesTable).values([
      {
        planId: plan.id,
        currencyCode: 'INR',
        cycle: 'monthly',
        amountInSmallestUnit: 10000,
        displayAmount: '100',
        effectiveFrom: past
      },
      {
        planId: plan.id,
        currencyCode: 'INR',
        cycle: 'monthly',
        amountInSmallestUnit: 20000,
        displayAmount: '200',
        effectiveFrom: current
      },
      {
        planId: plan.id,
        currencyCode: 'INR',
        cycle: 'monthly',
        amountInSmallestUnit: 30000,
        displayAmount: '300',
        effectiveFrom: future
      }
    ])

    const plans = await getPublicPlans()
    const found = plans.find(p => p.id === plan.id)
    expect(found).toBeDefined()
    expect(found!.prices).toHaveLength(1)
    expect(found!.prices[0]!.displayAmount).toBe('200')
    expect(found!.features.max_tables).toBe(-1)
    expect(found!.features.max_storage_mb).toBe(250)
  })
})
