import { LiveSessionClient } from './_components/live-session-client'

export default async function LiveSessionPage({
  params
}: {
  params: Promise<{ restaurantId: string; sessionId: string }>
}) {
  const { restaurantId, sessionId } = await params

  return <LiveSessionClient restaurantId={restaurantId} sessionId={sessionId} />
}
