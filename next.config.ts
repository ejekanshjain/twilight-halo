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
      {
        // test
        hostname: 'images.unsplash.com'
      },
      {
        // dev
        hostname: 'pub-54235c5321cd40418789d6776ac6ccd5.r2.dev'
      }
    ]
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '64mb'
    }
  }
}

const withBundleAnalyzer = bundleAnalyzer({
  enabled: env.ANALYZE === 'true'
})

export default withWorkflow(withBundleAnalyzer(nextConfig))
