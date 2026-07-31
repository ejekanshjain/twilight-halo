import { NextResponse } from 'next/server'

/**
 * Proxy middleware function
 *
 * This function acts as a pass-through proxy that allows requests to continue
 * to their intended destination without modification.
 *
 * @returns NextResponse that continues the request chain
 */
export function proxy() {
  return NextResponse.next()
}

/**
 * Middleware configuration
 *
 * Defines which routes this middleware should be applied to using the matcher pattern.
 * The current configuration excludes specific paths that should not be intercepted.
 */
export const config = {
  matcher: [
    {
      /**
       * Route matching pattern
       *
       * This regex pattern matches all routes EXCEPT:
       * - /_next/static - Next.js static assets
       * - /_next/image - Next.js image optimization
       * - /favicon.ico - Browser favicon
       * - /.well-known/workflow/ - Internal workflow paths
       *
       * Excluding these paths ensures that:
       * 1. Static assets load efficiently without middleware overhead
       * 2. Image optimization is not interrupted
       * 3. Workflow execution and resumption function correctly
       */
      source:
        '/((?!_next/static|_next/image|favicon.ico|.well-known/workflow/).*)'
    }
  ]
}
