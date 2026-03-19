import { ThemeProvider } from 'next-themes'
import { notFound } from 'next/navigation'
import { getMenuItemsCached } from '~/app/(menu)/actions/menu-items'
import {
  getCurrentPlanCached,
  getRestaurantBySlugCached
} from '~/app/(menu)/actions/restaurant'
import { getTableCached } from '~/app/(menu)/actions/table'
import { geistMono, geistSans } from '~/app/fonts'
import '~/app/globals.css'
import '~/app/themes/bubblegum.css'
import '~/app/themes/caffeine.css'
import '~/app/themes/cosmic-night.css'
import '~/app/themes/cyberpunk.css'
import '~/app/themes/default.css'
import '~/app/themes/ocean-breeze.css'
import '~/app/themes/pastel-dreams.css'
import '~/app/themes/sunset-horizon.css'
import '~/app/themes/tangerine.css'
import { Loader } from '~/components/loader'
import { ReactQueryProvider } from '~/components/react-query-provider'
import { ScreenSize } from '~/components/screen-size'
import { Toaster } from '~/components/ui/sonner'
import { env } from '~/env'

export default async function MenuLayout({
  children,
  params: nextParams
}: Readonly<{
  children: React.ReactNode
  params: Promise<{
    restaurant: string
    table: string
  }>
}>) {
  const params = await nextParams

  const restaurant = await getRestaurantBySlugCached({
    slug: params.restaurant
  })

  if (!restaurant.data) return notFound()

  const [plan, table, menuItems] = await Promise.all([
    getCurrentPlanCached({
      userId: restaurant.data.ownerId
    }),
    getTableCached({
      restaurantId: restaurant.data.id,
      slug: params.table
    }),
    getMenuItemsCached({
      restaurantId: restaurant.data.id
    })
  ])

  if (!plan.data || !table.data || !menuItems.data?.length) return notFound()

  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-color-theme={
        plan.data.enableColorTheme ? restaurant.data.colorTheme : 'default'
      }
    >
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        <ReactQueryProvider>
          <ThemeProvider
            attribute="class"
            defaultTheme={restaurant.data.defaultTheme}
            enableSystem
          >
            <Loader />
            {children}
            {env.APP_ENV === 'development' ? <ScreenSize /> : null}
            <Toaster />
          </ThemeProvider>
        </ReactQueryProvider>
      </body>
    </html>
  )
}

/** Forces dynamic rendering - page will be re-rendered on each request */
export const dynamic = 'force-dynamic'
