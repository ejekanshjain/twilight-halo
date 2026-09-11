/**
 * Shared Motion timing for marketing reveal animations.
 * Scroll-triggered sections wait until they are further on screen,
 * then fade in over a longer duration so the motion is visible.
 */
export const marketingEase = [0.16, 1, 0.3, 1] as const

export const marketingInView = {
  once: true,
  amount: 0.28,
  margin: '0px 0px -12% 0px'
} as const

export const marketingDuration = {
  base: 1.15,
  slow: 1.45
} as const

export const marketingDelay = {
  start: 0.22,
  stagger: 0.18
} as const

export function marketingReveal(
  delay = 0,
  duration: number = marketingDuration.base
) {
  return {
    delay: marketingDelay.start + delay,
    duration,
    ease: marketingEase
  }
}
