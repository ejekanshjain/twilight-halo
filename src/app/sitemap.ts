import type { MetadataRoute } from 'next'
import { env } from '~/env'
import { docsNavigation } from '~/lib/docs-navigation'

export const dynamic = 'force-dynamic'

export default function sitemap(): MetadataRoute.Sitemap {
  if (env.APP_ENV === 'staging') return []

  const baseUrl = env.BETTER_AUTH_URL
  const lastModified = new Date()

  const docsRoutes = docsNavigation.flatMap(item =>
    item.items.map(subItem => subItem.href)
  )

  const routes = [
    '/',
    '/pricing',
    '/contact-us',
    '/privacy',
    '/terms',
    '/login',
    '/demo',
    ...docsRoutes
  ]

  return routes.map(path => ({
    url: `${baseUrl}${path === '/' ? '' : path}`,
    lastModified,
    changeFrequency: path === '/' ? 'weekly' : 'monthly',
    priority: path === '/' ? 1 : 0.7
  }))
}
