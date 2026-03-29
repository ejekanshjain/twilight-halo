import { getAuthSession } from '~/lib/auth'
import { RestaurantOnboarding } from '../components/onboarding'

export default async function Page() {
  const authSession = await getAuthSession()

  return (
    <RestaurantOnboarding
      user={{
        email: authSession?.user.email,
        phone: authSession?.user.phone
      }}
    />
  )
}
