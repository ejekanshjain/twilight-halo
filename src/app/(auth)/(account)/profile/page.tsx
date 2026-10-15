import { UserCog } from 'lucide-react'
import { PageHeading } from '~/components/page-heading'
import { ConnectedApps } from './connected-apps'
import { ProfileForm } from './profile-form'

export default function ProfilePage() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-4 sm:p-6">
      <PageHeading
        title="Your Profile"
        description="Update your name, review your account, and manage connected AI tools."
        icon={UserCog}
      />
      <ProfileForm />
      <ConnectedApps />
    </div>
  )
}
