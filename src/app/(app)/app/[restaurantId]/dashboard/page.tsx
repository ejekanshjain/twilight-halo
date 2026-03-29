export default async function RestaurantDashboardPage({
  params
}: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = await params

  return (
    <div className="w-full">
      <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
      <p className="text-muted-foreground mt-2">
        Restaurant: <span className="font-medium">{restaurantId}</span>
      </p>
    </div>
  )
}
