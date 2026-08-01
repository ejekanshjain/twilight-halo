'use client'

import { useEffect, useMemo, useState } from 'react'
import type { PublicPlan, PublicPlanPrice } from '~/lib/public-pricing-client'

type UsePricingSelectorResult = {
  cycle: string
  setCycle: (nextCycle: string) => void
  currency: string
  setCurrency: (nextCurrency: string) => void
  availableCycles: string[]
  availableCurrencies: string[]
  getPlanPrice: (plan: PublicPlan) => PublicPlanPrice | undefined
}

export function usePricingSelector(
  plans: PublicPlan[]
): UsePricingSelectorResult {
  const availableCycles = useMemo(() => {
    const set = new Set<string>()
    for (const plan of plans) {
      for (const price of plan.prices) set.add(price.cycle)
    }

    const order = ['monthly', 'annual']
    return Array.from(set).sort((a, b) => {
      const ai = order.indexOf(a)
      const bi = order.indexOf(b)
      if (ai === -1 && bi === -1) return a.localeCompare(b)
      if (ai === -1) return 1
      if (bi === -1) return -1
      return ai - bi
    })
  }, [plans])

  const [cycle, setCycle] = useState<string>(() => {
    if (availableCycles.includes('monthly')) return 'monthly'
    if (availableCycles.includes('annual')) return 'annual'
    return availableCycles[0] ?? 'monthly'
  })

  const availableCurrencies = useMemo(() => {
    const set = new Set<string>()
    for (const plan of plans) {
      for (const price of plan.prices) {
        if (price.cycle === cycle) set.add(price.currencyCode)
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [plans, cycle])

  const [currency, setCurrency] = useState<string>(
    () => availableCurrencies[0] ?? 'NA'
  )

  useEffect(() => {
    if (availableCycles.length === 0) return
    if (!availableCycles.includes(cycle)) {
      setCycle(availableCycles[0]!)
    }
  }, [availableCycles, cycle])

  useEffect(() => {
    if (availableCurrencies.length === 0) return
    if (!availableCurrencies.includes(currency)) {
      setCurrency(availableCurrencies[0]!)
    }
  }, [availableCurrencies, currency])

  const getPlanPrice = (plan: PublicPlan) =>
    plan.prices.find(p => p.currencyCode === currency && p.cycle === cycle)

  return {
    cycle,
    setCycle,
    currency,
    setCurrency,
    availableCycles,
    availableCurrencies,
    getPlanPrice
  }
}
