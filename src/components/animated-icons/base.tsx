'use client'

import {
  motion,
  useReducedMotion,
  type Transition,
  type Variants
} from 'framer-motion'
import {
  createElement,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode
} from 'react'

export type AnimatedIconProps = { className?: string }

/** Raw lucide icon geometry: `[tag, attributes][]`. */
export type IconNode = [string, Record<string, string | number>][]

const svgProps = {
  xmlns: 'http://www.w3.org/2000/svg',
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const
}

/**
 * The nearest interactive ancestor that should drive the icon's animation.
 * Covers sidebar rows, buttons, and links so the same icon plays on hover
 * wherever it is placed across the app; falls back to the icon itself.
 */
const HOVER_TARGET_SELECTOR =
  '[data-slot="sidebar-menu-button"], button, a[href], [role="button"], label'

/**
 * Tracks hover of the nearest interactive ancestor so the icon plays when the
 * whole control (row, button, link) is hovered — falling back
 * to the icon itself when rendered standalone.
 */
function useHoverTrigger(ref: React.RefObject<SVGSVGElement | null>) {
  const [active, setActive] = useState(false)

  useEffect(() => {
    const svg = ref.current
    if (!svg) return

    const target = svg.closest<HTMLElement>(HOVER_TARGET_SELECTOR) ?? svg
    const on = () => setActive(true)
    const off = () => setActive(false)

    target.addEventListener('mouseenter', on)
    target.addEventListener('mouseleave', off)

    return () => {
      target.removeEventListener('mouseenter', on)
      target.removeEventListener('mouseleave', off)
    }
  }, [ref])

  return active
}

function renderNodes(nodes: IconNode): ReactNode {
  return nodes.map(([tag, attrs]) => createElement(tag, attrs))
}

/**
 * Animated wrapper around a lucide `<svg>`. `variants`/`transition` drive the
 * root element; pass `children` to animate individual sub-paths instead.
 */
export function AnimatedIconBase({
  className,
  variants,
  transition,
  children
}: AnimatedIconProps & {
  variants?: Variants
  transition?: Transition
  children: ReactNode
}) {
  const ref = useRef<SVGSVGElement>(null)
  const active = useHoverTrigger(ref)
  const reduce = useReducedMotion()
  const state = active && !reduce ? 'animate' : 'normal'

  return (
    <motion.svg
      ref={ref}
      className={className}
      {...svgProps}
      style={{ transformOrigin: 'center' }}
      variants={variants}
      transition={transition}
      initial="normal"
      animate={state}
    >
      {children}
    </motion.svg>
  )
}

/**
 * Builds an animated icon whose whole `<svg>` transforms on hover (scale,
 * rotate, etc.). Sub-paths ride along statically.
 */
export function makeIcon(
  nodes: IconNode,
  variants: Variants,
  transition?: Transition
): ComponentType<AnimatedIconProps> {
  const Icon = (props: AnimatedIconProps) => (
    <AnimatedIconBase variants={variants} transition={transition} {...props}>
      {renderNodes(nodes)}
    </AnimatedIconBase>
  )
  Icon.displayName = 'AnimatedIcon'
  return Icon
}
