import { describe, expect, test } from 'bun:test'
import { buildSocialProviders } from '~/lib/social-providers'

const github = {
  BETTER_AUTH_GITHUB_ID: 'github_id',
  BETTER_AUTH_GITHUB_SECRET: 'github_secret'
}
const google = {
  BETTER_AUTH_GOOGLE_ID: 'google_id',
  BETTER_AUTH_GOOGLE_SECRET: 'google_secret'
}
const none = {
  BETTER_AUTH_GITHUB_ID: undefined,
  BETTER_AUTH_GITHUB_SECRET: undefined,
  BETTER_AUTH_GOOGLE_ID: undefined,
  BETTER_AUTH_GOOGLE_SECRET: undefined
}

describe('buildSocialProviders', () => {
  test('turns on only the providers with credentials', () => {
    expect(buildSocialProviders(none)).toEqual({})
    expect(Object.keys(buildSocialProviders({ ...none, ...github }))).toEqual([
      'github'
    ])
    expect(Object.keys(buildSocialProviders({ ...none, ...google }))).toEqual([
      'google'
    ])
  })

  test('passes each provider its own credentials', () => {
    expect(buildSocialProviders({ ...github, ...google })).toMatchObject({
      github: { clientId: 'github_id', clientSecret: 'github_secret' },
      google: { clientId: 'google_id', clientSecret: 'google_secret' }
    })
  })

  test('leaves a provider off when its ID or secret is missing', () => {
    expect(
      buildSocialProviders({
        ...none,
        BETTER_AUTH_GITHUB_ID: 'github_id',
        BETTER_AUTH_GOOGLE_SECRET: 'google_secret'
      })
    ).toEqual({})
  })
})
