import { ThemeProvider } from 'next-themes'
import { Loader } from '~/components/loader'
import { ReactQueryProvider } from '~/components/react-query-provider'
import { ScreenSize } from '~/components/screen-size'
import { Toaster } from '~/components/ui/sonner'
import { env } from '~/env'
import { geistMono, geistSans } from './fonts'
import './globals.css'
import './themes/default.css'

/**
 * Root layout component wrapping the entire application
 * Sets up HTML structure, language, hydration suppression, and default color theme
 * Applies Geist font variables to the body for consistent typography
 */
export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning data-color-theme="default">
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        <ReactQueryProvider>
          <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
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
