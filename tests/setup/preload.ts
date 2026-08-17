/**
 * Bun test preload (runs before every test file / worker).
 *
 * - In-memory PGlite Postgres (Electric WASM) via `~/db` mock
 * - R2 env cleared so storage stays in base64/dev mode (no real bucket I/O)
 * - `react.cache` → identity
 * - `getAuthSession` → AsyncLocalStorage (parallel-safe)
 * - `next/headers` cookies → ALS-scoped cookie jar (parallel-safe guest cart)
 *
 * Set `TEST_DATABASE=postgres` to use the real `DATABASE_URL` instead of PGlite.
 */
import { mock } from 'bun:test'
import { AsyncLocalStorage } from 'node:async_hooks'
import { createRequire } from 'node:module'
import path from 'node:path'

// ---------------------------------------------------------------------------
// Storage: force base64/dev mode (never hit a real R2 bucket from tests)
// ---------------------------------------------------------------------------
// Bun loads `.env` before preload. Unsetting these vars is not enough: values
// come back from the file. Empty strings become undefined via
// emptyStringAsUndefined in ~/env, so isR2Configured() is false for the suite.
for (const key of [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET_NAME',
  'R2_PUBLIC_URL'
] as const) {
  process.env[key] = ''
}

// Bun does not set the `react-server` export condition, so the real
// `server-only` package throws. Next.js client builds still fail on it.
mock.module('server-only', () => ({}))

// Workflow SDK needs a Next/workflow runtime transform (`use workflow` on
// functions). Unit tests only need fire-and-forget side effects (emails) to
// no-op instead of throwing WorkflowRuntimeError from start().
mock.module('workflow/api', () => ({
  start: async () => ({ runId: 'test-workflow-run' })
}))

// ---------------------------------------------------------------------------
// Database: PGlite (default) or real Postgres (escape hatch)
// ---------------------------------------------------------------------------

/** Default to WASM in-memory Postgres; opt into real PG with TEST_DATABASE=postgres. */
process.env.TEST_DATABASE ??= 'pglite'

if (process.env.TEST_DATABASE === 'pglite') {
  // Avoid requiring a live Postgres URL when only PGlite is used.
  // Other env vars (auth, email, etc.) still come from `.env` / CI secrets.
  process.env.DATABASE_URL ??= 'postgres://pglite.local/test'

  const { initPgliteDatabase } = await import('./pglite-db')
  const db = await initPgliteDatabase()

  const dbModule = {
    db
  }

  mock.module('~/db', () => dbModule)
  mock.module(
    path.resolve(import.meta.dir, '../../src/db/index.ts'),
    () => dbModule
  )
}

// ---------------------------------------------------------------------------
// Auth + cookies
// ---------------------------------------------------------------------------

type MockAuthSession = {
  user: { id: string; email: string; name: string; role?: string | null }
  session: { id: string; userId: string }
  isAdmin: boolean
  isSuperAdmin: boolean
}

const authAls = new AsyncLocalStorage<MockAuthSession | null>()
const cookieAls = new AsyncLocalStorage<Map<string, string>>()

/** Active jar for this async chain, or empty ephemeral map outside a context. */
function getCookieJar(): Map<string, string> {
  return cookieAls.getStore() ?? new Map()
}

/**
 * Run `fn` with an isolated cookie jar.
 * Nested calls reuse the outer jar so multi-step guest flows share cookies.
 */
export function runWithCookies<T>(fn: () => Promise<T>): Promise<T> {
  if (cookieAls.getStore()) return fn()
  return cookieAls.run(new Map(), fn)
}

export function clearTestCookies() {
  cookieAls.getStore()?.clear()
}

export function runWithAuthSession<T>(
  session: MockAuthSession | null,
  fn: () => Promise<T>
): Promise<T> {
  return authAls.run(session, fn)
}

const require = createRequire(import.meta.url)
const React = require('react') as typeof import('react')

mock.module('react', () => ({
  ...React,
  default: React,
  cache: <T extends (...args: never[]) => unknown>(fn: T) => fn
}))

const authModuleMock = {
  getAuthSession: async () => authAls.getStore() ?? null,
  auth: null as unknown
}

mock.module('~/lib/auth', () => authModuleMock)
mock.module(
  path.resolve(import.meta.dir, '../../src/lib/auth.ts'),
  () => authModuleMock
)

function cookieStore() {
  return {
    get: (name: string) => {
      const value = getCookieJar().get(name)
      return value === undefined ? undefined : { name, value }
    },
    getAll: () =>
      [...getCookieJar().entries()].map(([name, value]) => ({ name, value })),
    has: (name: string) => getCookieJar().has(name),
    set: (name: string, value: string) => {
      getCookieJar().set(name, value)
    },
    delete: (name: string) => {
      getCookieJar().delete(name)
    }
  }
}

mock.module('next/headers', () => ({
  headers: async () => {
    const h = new Headers()
    const jar = getCookieJar()
    if (jar.size) {
      h.set(
        'cookie',
        [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ')
      )
    }
    return h
  },
  cookies: async () => cookieStore()
}))
