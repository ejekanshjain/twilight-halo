import bundleAnalyzer from '@next/bundle-analyzer'
import type { NextConfig } from 'next'
import { withWorkflow } from 'workflow/next'
import { env } from '~/env'

const nextConfig: NextConfig = {
  reactCompiler: true,
  images: {
    qualities: [75, 100],
    remotePatterns: [
      {
        hostname: 'avatars.githubusercontent.com'
      },
      {
        hostname: 'lh3.googleusercontent.com'
      },
      ...(env.R2_PUBLIC_URL
        ? [
            {
              hostname: new URL(env.R2_PUBLIC_URL).hostname
            }
          ]
        : []),
      {
        // test
        hostname: 'images.unsplash.com'
      },
      {
        // test
        hostname: 'plus.unsplash.com'
      }
    ]
  },
  experimental: {
    serverActions: {
      bodySizeLimit: env.APP_ENV === 'production' ? undefined : '64mb'
    }
  }
}

const withBundleAnalyzer = bundleAnalyzer({
  enabled: env.ANALYZE === 'true'
})

export default withWorkflow(withBundleAnalyzer(nextConfig))
