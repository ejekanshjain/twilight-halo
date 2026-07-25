/**
 * Bun test preload (runs before every test file).
 *
 * - `react.cache` → identity
 * - `getAuthSession` → AsyncLocalStorage (parallel-safe)
 * - `next/headers` cookies → ALS-scoped cookie jar (parallel-safe guest cart)
 */
import { mock } from 'bun:test'
import { AsyncLocalStorage } from 'node:async_hooks'
import { createRequire } from 'node:module'
import path from 'node:path'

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
    set: (name: string, value: string, _opts?: Record<string, unknown>) => {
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
