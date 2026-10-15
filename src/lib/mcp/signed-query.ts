import 'server-only'

import { verifyOAuthQueryParams } from '@better-auth/oauth-provider'
import { auth } from '~/lib/auth'

type SearchParams = Record<string, string | string[] | undefined>

// Parameters the OAuth provider adds when it signs an authorize request.
const SIGNING_PARAMS = ['sig', 'exp', 'ba_iat', 'ba_pl', 'ba_param']

/**
 * The AI tool's authorize request that the OAuth provider signed and sent to
 * the login or approval page. Null for an ordinary page visit, a tampered
 * link, or one past its 10-minute expiry.
 */
export async function verifiedOAuthQuery(params: SearchParams) {
  if (typeof params.sig !== 'string') return null

  // Only the parameters the provider listed in `ba_param` are signed.
  const signedNames = new Set([params.ba_param ?? []].flat())
  const query = new URLSearchParams()
  for (const [name, value] of Object.entries(params)) {
    if (name !== 'sig' && !signedNames.has(name)) continue
    for (const item of [value ?? []].flat()) query.append(name, item)
  }

  const { secret } = await auth.$context
  return (await verifyOAuthQueryParams(query.toString(), secret)) ? query : null
}

/**
 * Where to send you after you sign in for an AI tool: the original authorize
 * request, which then shows the approval page. Signing in satisfies a
 * `prompt=login`, so that value is dropped to avoid looping back to login.
 */
export function authorizeResumePath(query: URLSearchParams) {
  const resume = new URLSearchParams(query)
  for (const name of SIGNING_PARAMS) resume.delete(name)

  const prompt = resume
    .get('prompt')
    ?.split(' ')
    .filter(value => value && value !== 'login')
  if (prompt?.length) resume.set('prompt', prompt.join(' '))
  else resume.delete('prompt')

  return `/api/auth/oauth2/authorize?${resume}`
}
