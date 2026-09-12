import type { MetadataRoute } from 'next'
import { siteConfig } from '~/lib/siteConfig'
import { LIGHT_DEFAULTS } from '~/lib/theme'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: siteConfig.name,
    short_name: siteConfig.name,
    description: siteConfig.tagline,
    start_url: '/app',
    scope: '/app',
    display: 'standalone',
    background_color: LIGHT_DEFAULTS.background,
    theme_color: LIGHT_DEFAULTS.primary,
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png'
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png'
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable'
      }
    ]
  }
}
