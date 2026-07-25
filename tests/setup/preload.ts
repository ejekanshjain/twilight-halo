/**
 * Bun test preload (runs before every test file).
 *
 * - `react.cache` → identity (no sticky memoization across tests)
 * - `getAuthSession` → AsyncLocalStorage (parallel-safe actor context)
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

/** Used by test helpers only - not part of the public test API. */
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
