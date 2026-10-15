import { describe, expect, test } from 'bun:test'
import { authorizeResumePath } from '~/lib/mcp/signed-query'

describe('authorizeResumePath', () => {
  test('drops signing params and the satisfied login prompt', () => {
    const query = new URLSearchParams({
      client_id: 'https://claude.ai/oauth/client.json',
      redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
      prompt: 'login consent',
      state: 'abc',
      sig: 'signature',
      exp: '1700000000',
      ba_iat: '1700000000000'
    })
    query.append('ba_param', 'client_id')

    const resumed = new URL(authorizeResumePath(query), 'http://localhost')
    expect(resumed.pathname).toBe('/api/auth/oauth2/authorize')
    expect(Object.fromEntries(resumed.searchParams)).toEqual({
      client_id: 'https://claude.ai/oauth/client.json',
      redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
      prompt: 'consent',
      state: 'abc'
    })
  })

  test('removes a prompt that only asked for login', () => {
    const query = new URLSearchParams({ client_id: 'x', prompt: 'login' })
    expect(authorizeResumePath(query)).toBe(
      '/api/auth/oauth2/authorize?client_id=x'
    )
  })
})
