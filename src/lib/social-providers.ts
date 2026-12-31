import 'server-only'

import { env } from '~/env'
import { SOCIAL_PROVIDERS } from './constants'

type SocialEnv = Pick<
  typeof env,
  | 'BETTER_AUTH_GITHUB_ID'
  | 'BETTER_AUTH_GITHUB_SECRET'
  | 'BETTER_AUTH_GOOGLE_ID'
  | 'BETTER_AUTH_GOOGLE_SECRET'
>

/** Builds the Better Auth config for each provider that has both an ID and a secret. */
export const buildSocialProviders = ({
  BETTER_AUTH_GITHUB_ID: githubId,
  BETTER_AUTH_GITHUB_SECRET: githubSecret,
  BETTER_AUTH_GOOGLE_ID: googleId,
  BETTER_AUTH_GOOGLE_SECRET: googleSecret
}: SocialEnv) => ({
  ...(githubId && githubSecret
    ? {
        github: {
          prompt: 'select_account' as const,
          clientId: githubId,
          clientSecret: githubSecret
        }
      }
    : {}),
  ...(googleId && googleSecret
    ? {
        google: {
          prompt: 'select_account' as const,
          clientId: googleId,
          clientSecret: googleSecret
        }
      }
    : {})
})

export const socialProviders = buildSocialProviders(env)

/** Providers the sign-in page shows, in display order. */
export const enabledSocialProviders = SOCIAL_PROVIDERS.filter(
  provider => provider in socialProviders
)
