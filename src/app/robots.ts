/**
 * @fileoverview Robots.txt Configuration
 *
 * This file generates the robots.txt file for the application, which instructs
 * web crawlers and search engine bots on how to interact with the site.
 *
 * **Behavior:**
 * - **Staging Environment:** Blocks all crawlers to prevent indexing of staging sites
 * - **Production Environment:** Allows crawling with specific disallow rules for private pages
 *
 * **Disallowed Routes:**
 * - API endpoints (/api)
 * - Admin panel (/admin)
 * - Restaurant app (/app)
 * - Invitations (/invite)
 * - Menu pages (/m)
 * - Account pages (/profile and /support)
 *
 * @module app/robots
 */

import type { MetadataRoute } from 'next'
import { env } from '~/env'

/** Forces dynamic rendering: Next.js re-renders this page on every request. */
export const dynamic = 'force-dynamic'

/**
 * Robots.txt Generator
 *
 * Generates the robots.txt file dynamically based on the current environment.
 * This ensures staging environments are never indexed by search engines while
 * production sites have proper SEO configuration.
 *
 * @returns {MetadataRoute.Robots} The robots.txt configuration object
 */
export default function robots(): MetadataRoute.Robots {
  // Block all crawlers in staging to prevent accidental indexing
  if (env.APP_ENV === 'staging') {
    return {
      rules: [
        {
          userAgent: '*',
          disallow: '/'
        }
      ]
    }
  }

  const baseUrl = env.BETTER_AUTH_URL

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // Disallow private/authenticated routes and API endpoints
        disallow: [
          '/api/', // API endpoints
          '/admin', // Admin panel
          '/app', // Restaurant app
          '/invite', // Invitations
          '/m', // Menu pages
          '/profile', // Account profile
          '/support' // Account support
        ]
      }
    ],
    sitemap: `${baseUrl}/sitemap.xml`, // Reference to the XML sitemap
    host: baseUrl // Canonical host URL
  }
}
