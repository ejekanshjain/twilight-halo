import { describe, expect, test } from 'bun:test'
import {
  formatStorageSize,
  megabytesToBytes,
  menuCategoryLimit,
  planUsageRatio,
  UNLIMITED,
  type PlanUsageMetric
} from '~/lib/plan-usage'

const countMetric = (used: number, limit: number): PlanUsageMetric => ({
  key: 'tables',
  used,
  limit,
  unit: 'count'
})

describe('plan usage', () => {
  test('category limit is one per four menu items, and stays unlimited', () => {
    expect(menuCategoryLimit(4)).toBe(1)
    expect(menuCategoryLimit(5)).toBe(2)
    expect(menuCategoryLimit(200)).toBe(50)
    expect(menuCategoryLimit(0)).toBe(0)
    expect(menuCategoryLimit(UNLIMITED)).toBe(UNLIMITED)
  })

  test('ratio caps at the limit and never divides by zero', () => {
    expect(planUsageRatio(countMetric(0, 50))).toBe(0)
    expect(planUsageRatio(countMetric(25, 50))).toBe(0.5)
    expect(planUsageRatio(countMetric(50, 50))).toBe(1)
    // Past the limit still reads as full rather than overflowing the bar.
    expect(planUsageRatio(countMetric(90, 50))).toBe(1)
    // A zero limit means the plan excludes the feature.
    expect(planUsageRatio(countMetric(0, 0))).toBe(0)
    expect(planUsageRatio(countMetric(3, 0))).toBe(1)
    // Unlimited never fills.
    expect(planUsageRatio(countMetric(9999, UNLIMITED))).toBe(0)
  })

  test('storage reads in the largest unit that stays legible', () => {
    expect(formatStorageSize(0)).toBe('0 KB')
    expect(formatStorageSize(2048)).toBe('2 KB')
    expect(formatStorageSize(megabytesToBytes(1))).toBe('1 MB')
    expect(formatStorageSize(megabytesToBytes(500))).toBe('500 MB')
    expect(formatStorageSize(megabytesToBytes(1536))).toBe('1.5 GB')
    expect(formatStorageSize(megabytesToBytes(2048))).toBe('2 GB')
  })
})
