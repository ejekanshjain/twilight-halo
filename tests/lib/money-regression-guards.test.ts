import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = join(import.meta.dir, '..', '..')

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (/\.(ts|tsx)$/.test(entry)) out.push(full)
  }
  return out
}

const files = walk(join(ROOT, 'src')).map(full => ({
  path: relative(ROOT, full),
  text: readFileSync(full, 'utf8')
}))

const hits = (
  pattern: RegExp,
  filter: (path: string) => boolean = () => true
) =>
  files
    .filter(f => filter(f.path))
    .flatMap(f =>
      f.text
        .split('\n')
        .map((line, index) => ({ line, index }))
        .filter(({ line }) => pattern.test(line))
        .map(({ index }) => `${f.path}:${index + 1}`)
    )

/**
 * Non-money uses of float formatting: percentages and star ratings.
 * Anything else that formats with toFixed is money and belongs in the money module.
 */
const FLOAT_FORMAT_ALLOWED = [
  'src/components/dashboard/stat-card.tsx',
  'src/app/(app)/app/[restaurantId]/dashboard/_components/restaurant-dashboard.tsx',
  'src/app/(app)/actions/tax-classes.ts',
  'src/lib/money.ts',
  'src/lib/menu-import.ts',
  'src/lib/format-currency.ts',
  // Border radius slider, not money.
  'src/app/(app)/app/[restaurantId]/menu-appearance/_components/theme-editor.tsx'
]

describe('money regression guards', () => {
  test('retired helpers stay retired', () => {
    expect(
      hits(/roundMoney2|moneyAmountValidation|amountInSmallestUnit/)
    ).toEqual([])
    expect(hits(/Decimal\.set\(/)).toEqual([])
  })

  test('the calculation engine does not format', () => {
    expect(
      hits(/formatCurrency\(/, path => path === 'src/lib/calculation.ts')
    ).toEqual([])
  })

  test('app code does not round money with toFixed or parse it with parseFloat', () => {
    const inApp = (path: string) =>
      (path.startsWith('src/app/') || path.startsWith('src/components/')) &&
      !FLOAT_FORMAT_ALLOWED.includes(path)
    expect(hits(/\.toFixed\(/, inApp)).toEqual([])
    expect(
      hits(
        /parseFloat\(/,
        path => inApp(path) && !path.includes('upsert-tax-class-dialog')
      )
    ).toEqual([])
  })

  test('money fields are not coerced to numbers in app code', () => {
    expect(
      hits(
        /\bNumber\((invoice|payment|refundTarget|order|o|item|addOn|found\.addOn|ci|line)\.(total|amount|price|refundedAmount|balanceDue|amountPaid|amountRefunded|totalTax|totalDiscount|unitPrice|compareAtPrice|subTotal|itemSubtotal)\b/,
        path =>
          path.startsWith('src/app/') || path.startsWith('src/components/')
      )
    ).toEqual([])
  })
})
