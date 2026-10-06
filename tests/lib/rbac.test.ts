import { describe, expect, test } from 'bun:test'
import { isManagerRole, roleArticle } from '~/lib/rbac'

describe('restaurant role copy', () => {
  test('manager roles are owner and admin', () => {
    expect(isManagerRole('owner')).toBe(true)
    expect(isManagerRole('admin')).toBe(true)
    expect(isManagerRole('staff')).toBe(false)
    expect(isManagerRole(null)).toBe(false)
    expect(isManagerRole(undefined)).toBe(false)
  })

  test('roleArticle uses a or an to match the role', () => {
    expect(roleArticle('owner')).toBe('an owner')
    expect(roleArticle('admin')).toBe('an admin')
    expect(roleArticle('staff')).toBe('a staff member')
    expect(roleArticle('guest')).toBe('a guest')
  })
})
