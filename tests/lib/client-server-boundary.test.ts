/**
 * Guard: client modules must not import server-only runtime modules or the DB
 * schema. Catches L-39-style leaks before a production build.
 */
import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const SRC = path.resolve(import.meta.dir, '../../src')

/** Import paths that must never appear in a `'use client'` module. */
const FORBIDDEN_IMPORT_RE =
  /from\s+['"](~\/db(?:\/(?:schema|enums|relations|common|index))?|~\/env|~\/lib\/(?:invoices|public-pricing|auth|safe-action|storage|email-service|nodemailer|plan-limits|restaurant-access|plan-assignments|ai-daily-limits|setup-(?:india|uk)-tax-config|dashboard-metrics|orders|charges|payments|demo-data\/(?:generate|remove)|reports\/[^'"]+|mcp\/[^'"]+)|server-only|drizzle-orm(?:\/[^'"]*)?)['"]/

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const full = path.join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) walk(full, out)
    else if (/\.(ts|tsx)$/.test(name)) out.push(full)
  }
  return out
}

describe('client / server boundary', () => {
  test('no use-client file imports server runtime or db modules', () => {
    const violations: string[] = []

    for (const file of walk(SRC)) {
      const source = readFileSync(file, 'utf8')
      if (
        !source.includes("'use client'") &&
        !source.includes('"use client"')
      ) {
        continue
      }

      for (const [index, line] of source.split('\n').entries()) {
        // Type-only imports are erased and do not pull runtime code, but we
        // still ban them for db/env so future value imports are harder to add.
        if (!FORBIDDEN_IMPORT_RE.test(line)) continue
        // Allow explicit client-safe siblings
        if (line.includes('public-pricing-client')) continue
        if (line.includes('auth-client')) continue
        if (line.includes('safe-action-client')) continue

        const rel = path.relative(SRC, file)
        violations.push(`${rel}:${index + 1}: ${line.trim()}`)
      }
    }

    expect(violations).toEqual([])
  })
})
