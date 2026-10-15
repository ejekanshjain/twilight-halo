import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getAiToolConsentAction } from '~/app/actions/connected-apps'
import { Logo } from '~/components/logo'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '~/components/ui/card'
import { getAuthSession } from '~/lib/auth'
import { verifiedOAuthQuery } from '~/lib/mcp/signed-query'
import { privatePageRobots } from '~/lib/seo'
import { ConsentButtons } from './consent-buttons'

export const metadata: Metadata = {
  title: 'Connect an AI Tool',
  robots: privatePageRobots
}

const READABLE_DATA = [
  'Reports and the dashboard summary',
  'Orders and invoices, including guest names, phone numbers, and emails',
  'Menu, tables, live sessions, reviews, and team members'
]

/**
 * Approval page for an AI tool, such as ChatGPT or Claude, asking to read
 * restaurant data. The OAuth provider sends you here with a signed request.
 */
export default async function ConnectPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const oauthQuery = await verifiedOAuthQuery(await searchParams)
  if (!oauthQuery) {
    return (
      <ConnectCard
        title="Connection Request Expired"
        description="Start connecting again from your AI tool. Each request is valid for 10 minutes."
      />
    )
  }

  if (!(await getAuthSession())) redirect(`/login?${oauthQuery}`)

  const result = await getAiToolConsentAction({
    clientId: oauthQuery.get('client_id') ?? ''
  })
  if (!result?.data) {
    return (
      <ConnectCard
        title="AI Tool Not Recognized"
        description={
          result?.serverError ??
          'Start connecting again from the AI tool you want to use.'
        }
      />
    )
  }

  const { name, host, restaurants, isImpersonating } = result.data
  const canAllow = restaurants.length > 0 && !isImpersonating

  return (
    <ConnectCard
      title={`Connect ${name}`}
      description={
        host && host !== name
          ? `${name} from ${host} wants to read your restaurant data.`
          : `${name} wants to read your restaurant data.`
      }
      footer={<ConsentButtons canAllow={canAllow} />}
    >
      {isImpersonating ? (
        <p className="text-destructive text-sm">
          Stop impersonating before you connect an AI tool. A connection made
          now keeps access after you stop.
        </p>
      ) : restaurants.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          None of your restaurants can be connected. AI tools need you to be an
          owner or admin of a restaurant on a plan with AI tool access.
        </p>
      ) : (
        <>
          <section className="space-y-2">
            <h2 className="text-sm font-medium">What It Can Read</h2>
            <ul className="text-muted-foreground list-disc space-y-1 pl-5 text-sm">
              {READABLE_DATA.map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="text-muted-foreground text-sm">
              It can&apos;t place orders, change settings, or edit anything.
            </p>
          </section>
          <section className="space-y-2">
            <h2 className="text-sm font-medium">Restaurants</h2>
            <ul className="divide-y rounded-md border text-sm">
              {restaurants.map(restaurant => (
                <li
                  key={restaurant.id}
                  className="flex items-center justify-between gap-2 px-3 py-2"
                >
                  <span className="truncate">{restaurant.name}</span>
                  <span className="text-muted-foreground shrink-0 capitalize">
                    {restaurant.role}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-muted-foreground text-xs">
              Restaurants you start managing later are included too. Disconnect
              it anytime from{' '}
              <Link
                href="/profile"
                className="text-primary underline-offset-4 hover:underline"
              >
                your profile
              </Link>
              .
            </p>
          </section>
        </>
      )}
    </ConnectCard>
  )
}

function ConnectCard({
  title,
  description,
  children,
  footer
}: {
  title: string
  description: string
  children?: React.ReactNode
  footer?: React.ReactNode
}) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1 text-center">
          <Link href="/" className="mx-auto mb-4 inline-flex">
            <Logo size={40} priority className="text-xl" />
          </Link>
          <CardTitle className="text-2xl font-bold">{title}</CardTitle>
          <CardDescription className="text-sm">{description}</CardDescription>
        </CardHeader>
        {children && (
          <CardContent className="space-y-6">{children}</CardContent>
        )}
        {footer && <CardFooter>{footer}</CardFooter>}
      </Card>
    </div>
  )
}
