'use client'

import { useEffect } from 'react'

/** Registers the network-passthrough service worker for /app installability. */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return

    void navigator.serviceWorker
      .register('/sw.js', { scope: '/app' })
      .catch(() => {
        // Installability degrades without a worker; ignore registration failures.
      })
  }, [])

  return null
}
