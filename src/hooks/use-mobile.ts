import * as React from 'react'

/** Mobile breakpoint threshold in pixels (matches Tailwind sm breakpoint) */
const MOBILE_BREAKPOINT = 768

/**
 * Hook to detect if the viewport is at mobile size.
 *
 * Watches the window size and returns true when width < 768px (Tailwind sm breakpoint).
 * Updates reactively on window resize events.
 *
 * **Note:** Returns undefined during SSR/hydration, then updates once mounted.
 *
 * @returns {boolean} True if viewport width is less than 768px, false otherwise
 *
 * @example
 * const isMobile = useIsMobile()
 * {isMobile ? <MobileNav /> : <DesktopNav />}
 */
export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(undefined)

  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
    const onChange = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT)
    }
    mql.addEventListener('change', onChange)
    setIsMobile(window.innerWidth < MOBILE_BREAKPOINT)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  return !!isMobile
}
