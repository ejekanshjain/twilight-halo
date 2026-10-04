import bundleAnalyzer from '@next/bundle-analyzer'
import createMDX from '@next/mdx'
import type { NextConfig } from 'next'
import { withWorkflow } from 'workflow/next'
import { env } from '~/env'

const nextConfig: NextConfig = {
  pageExtensions: ['js', 'jsx', 'md', 'mdx', 'ts', 'tsx'],
  reactCompiler: true,
  devIndicators: false,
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
        : [])
    ]
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '32mb'
    },
    mdxRs: {
      mdxType: 'gfm'
    }
  },
  headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'none'"
          }
        ]
      }
    ]
  }
}

const withMDX = createMDX()

const withBundleAnalyzer = bundleAnalyzer({
  enabled: env.ANALYZE === 'true'
})

export default withWorkflow(withBundleAnalyzer(withMDX(nextConfig)))
