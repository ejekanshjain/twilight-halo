'use client'

import { motion, type Variants } from 'framer-motion'
import type { CSSProperties } from 'react'
import { AnimatedIconBase } from './base'

/**
 * Animated icons. Each replicates its lucide counterpart
 * on hover of the surrounding control (sidebar row, button, link),
 * plays a short motion built around the icon's *meaning* — only
 * the relevant paths move (a cog's teeth turn, dots light up, a line retraces),
 * while the rest of the icon stays put. Drop-in replacements for the lucide
 * components: same names, same `{ className }` prop.
 *
 * Every path is present and fully drawn at rest, so hovering never flashes a
 * blank or redraws the icon from nothing.
 */

type IconProps = { className?: string }

const EASE = [0.65, 0, 0.35, 1] as const
const T = { duration: 0.45, ease: EASE }
const SPRING = { type: 'spring', stiffness: 150, damping: 13 } as const

/** Transform around a path's own bounding box rather than the SVG's. */
const box = (origin: string): CSSProperties => ({
  transformBox: 'fill-box',
  transformOrigin: origin
})

/**
 * Pulse a small element (dot, tick) — out and back. Starts and ends at the
 * icon's rest scale so hovering never snaps to a different pose.
 */
const pop = (delay = 0): Variants => ({
  normal: { scale: 1 },
  animate: {
    scale: [1, 1.35, 1],
    transition: { duration: 0.45, ease: EASE, delay }
  }
})

/**
 * Nudge a path sideways and back — a small shuffle that begins from rest.
 */
const nudgeX = (distance = 2, delay = 0): Variants => ({
  normal: { x: 0 },
  animate: {
    x: [0, distance, 0],
    transition: { duration: 0.45, ease: EASE, delay }
  }
})

// --- App sidebar ---------------------------------------------------------

// Home: the door swings open and shut.
export function Home({ className }: IconProps) {
  return (
    <AnimatedIconBase className={className}>
      <path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <motion.path
        d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"
        style={box('bottom')}
        variants={{
          normal: { scaleY: 1 },
          animate: { scaleY: [1, 0.1, 1], transition: T }
        }}
      />
    </AnimatedIconBase>
  )
}

// Activity: the trace spikes like a heartbeat.
const PULSE =
  'M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2'
export function Activity({ className }: IconProps) {
  return (
    <AnimatedIconBase className={className}>
      <motion.path
        d={PULSE}
        style={box('center')}
        variants={{
          normal: { scaleY: 1 },
          animate: {
            scaleY: [1, 1.35, 0.9, 1],
            transition: { duration: 0.6, ease: EASE }
          }
        }}
      />
    </AnimatedIconBase>
  )
}

// Zap: the bolt flashes — a quick charge.
const BOLT =
  'M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z'
export function Zap({ className }: IconProps) {
  return (
    <AnimatedIconBase className={className}>
      <motion.path
        d={BOLT}
        style={box('center')}
        variants={{
          normal: { scale: 1, opacity: 1 },
          animate: {
            scale: [1, 1.18, 1],
            opacity: [1, 0.45, 1],
            transition: { duration: 0.4, ease: EASE }
          }
        }}
      />
    </AnimatedIconBase>
  )
}

// ListTree: the rows extend out one after another.
export function ListTree({ className }: IconProps) {
  return (
    <AnimatedIconBase className={className}>
      <path d="M3 10a2 2 0 0 0 2 2h3" />
      <path d="M3 5v12a2 2 0 0 0 2 2h3" />
      <motion.path d="M8 5h13" variants={nudgeX(2, 0)} />
      <motion.path d="M13 12h8" variants={nudgeX(2, 0.08)} />
      <motion.path d="M13 19h8" variants={nudgeX(2, 0.16)} />
    </AnimatedIconBase>
  )
}

// UtensilsCrossed: a gleam runs along the cutlery.
export function UtensilsCrossed({ className }: IconProps) {
  const paths = [
    'm16 2-2.3 2.3a3 3 0 0 0 0 4.2l1.8 1.8a3 3 0 0 0 4.2 0L22 8',
    'M15 15 3.3 3.3a4.2 4.2 0 0 0 0 6l7.3 7.3c.7.7 2 .7 2.8 0L15 15Zm0 0 7 7',
    'm2.1 21.8 6.4-6.3',
    'm19 5-7 7'
  ]
  return (
    <AnimatedIconBase className={className}>
      <motion.g
        style={box('center')}
        variants={{
          normal: { rotate: 0 },
          animate: { rotate: [0, -8, 0], transition: T }
        }}
      >
        {paths.map(d => (
          <path key={d} d={d} />
        ))}
      </motion.g>
    </AnimatedIconBase>
  )
}

// TableProperties: the divider draws down while the rows shuffle.
export function TableProperties({ className }: IconProps) {
  return (
    <AnimatedIconBase className={className}>
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <motion.path d="M21 9H3" variants={nudgeX(-2, 0.05)} />
      <motion.path d="M21 15H3" variants={nudgeX(-2, 0.13)} />
      <motion.path
        d="M15 3v18"
        style={box('center')}
        variants={{
          normal: { scaleY: 1 },
          animate: { scaleY: [1, 0.8, 1], transition: T }
        }}
      />
    </AnimatedIconBase>
  )
}

// ShoppingBag: the handle dips like something dropped in.
export function ShoppingBag({ className }: IconProps) {
  return (
    <AnimatedIconBase className={className}>
      <path d="M3.103 6.034h17.794" />
      <path d="M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z" />
      <motion.path
        d="M16 10a4 4 0 0 1-8 0"
        style={box('top')}
        variants={{
          normal: { scaleY: 1 },
          animate: { scaleY: [1, 0.4, 1], transition: T }
        }}
      />
    </AnimatedIconBase>
  )
}

// Star: a soft twinkle — a slight turn and pop.
const STAR =
  'M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z'
export function Star({ className }: IconProps) {
  return (
    <AnimatedIconBase className={className}>
      <motion.path
        d={STAR}
        style={box('center')}
        variants={{
          normal: { rotate: 0, scale: 1 },
          animate: { rotate: [0, 16, 0], scale: [1, 1.14, 1], transition: T }
        }}
      />
    </AnimatedIconBase>
  )
}

// BadgePercent: the two percent dots pulse on.
export function BadgePercent({ className }: IconProps) {
  return (
    <AnimatedIconBase className={className}>
      <path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" />
      <path d="m15 9-6 6" />
      <motion.path d="M9 9h.01" style={box('center')} variants={pop(0.1)} />
      <motion.path d="M15 15h.01" style={box('center')} variants={pop(0.2)} />
    </AnimatedIconBase>
  )
}

// CreditCard: the magnetic stripe is read left to right.
export function CreditCard({ className }: IconProps) {
  return (
    <AnimatedIconBase className={className}>
      <rect width="20" height="14" x="2" y="5" rx="2" />
      <motion.path
        d="M2 10h20"
        style={box('left')}
        variants={{
          normal: { scaleX: 1 },
          animate: { scaleX: [1, 0.55, 1], transition: T }
        }}
      />
    </AnimatedIconBase>
  )
}

// Users: the second person gives a small nod of acknowledgement.
export function Users({ className }: IconProps) {
  return (
    <AnimatedIconBase className={className}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <motion.g
        style={box('center')}
        variants={{
          normal: { scale: 1 },
          animate: { scale: [1, 1.12, 1], transition: T }
        }}
      >
        <path d="M16 3.128a4 4 0 0 1 0 7.744" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      </motion.g>
    </AnimatedIconBase>
  )
}

// Palette: the paint wells light up one by one.
export function Palette({ className }: IconProps) {
  const dots: [number, number][] = [
    [13.5, 6.5],
    [17.5, 10.5],
    [8.5, 7.5],
    [6.5, 12.5]
  ]
  return (
    <AnimatedIconBase className={className}>
      <path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z" />
      {dots.map(([cx, cy], i) => (
        <motion.circle
          key={`${cx}-${cy}`}
          cx={cx}
          cy={cy}
          r=".5"
          fill="currentColor"
          style={box('center')}
          variants={pop(i * 0.09)}
        />
      ))}
    </AnimatedIconBase>
  )
}

// Settings: the cog turns a notch while its hub stays fixed.
export function Settings({ className }: IconProps) {
  return (
    <AnimatedIconBase className={className}>
      <motion.path
        d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"
        style={box('center')}
        variants={{
          normal: { rotate: 0 },
          animate: { rotate: 120, transition: SPRING }
        }}
      />
      <circle cx="12" cy="12" r="3" />
    </AnimatedIconBase>
  )
}

// Ticket: the perforation ticks blink in sequence.
export function Ticket({ className }: IconProps) {
  return (
    <AnimatedIconBase className={className}>
      <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
      <motion.path d="M13 5v2" style={box('center')} variants={pop(0)} />
      <motion.path d="M13 11v2" style={box('center')} variants={pop(0.1)} />
      <motion.path d="M13 17v2" style={box('center')} variants={pop(0.2)} />
    </AnimatedIconBase>
  )
}

// --- Admin sidebar (additional) -----------------------------------------

// MessageSquare: the bubble gives a little pop from its tail.
export function MessageSquare({ className }: IconProps) {
  return (
    <AnimatedIconBase className={className}>
      <motion.path
        d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z"
        style={box('left bottom')}
        variants={{
          normal: { scale: 1 },
          animate: { scale: [1, 1.12, 1], transition: T }
        }}
      />
    </AnimatedIconBase>
  )
}

// Package: the lid lifts as if the box is opening.
export function Package({ className }: IconProps) {
  const lift: Variants = {
    normal: { y: 0 },
    animate: { y: [0, -1.8, 0], transition: T }
  }
  return (
    <AnimatedIconBase className={className}>
      <path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z" />
      <path d="M12 22V12" />
      <motion.polyline points="3.29 7 12 12 20.71 7" variants={lift} />
      <motion.path d="m7.5 4.27 9 5.15" variants={lift} />
    </AnimatedIconBase>
  )
}

// Repeat: the two arrowheads chase around the loop.
export function Repeat({ className }: IconProps) {
  return (
    <AnimatedIconBase className={className}>
      <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
      <path d="M21 13v1a4 4 0 0 1-4 4H3" />
      <motion.path
        d="m17 2 4 4-4 4"
        variants={{
          normal: { x: 0 },
          animate: { x: [0, 2.5, 0], transition: T }
        }}
      />
      <motion.path
        d="m7 22-4-4 4-4"
        variants={{
          normal: { x: 0 },
          animate: { x: [0, -2.5, 0], transition: T }
        }}
      />
    </AnimatedIconBase>
  )
}

// Utensils: the fork and knife part like a place setting.
export function Utensils({ className }: IconProps) {
  return (
    <AnimatedIconBase className={className}>
      <motion.g
        variants={{
          normal: { x: 0 },
          animate: { x: [0, -1.5, 0], transition: T }
        }}
      >
        <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
        <path d="M7 2v20" />
      </motion.g>
      <motion.path
        d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"
        variants={{
          normal: { x: 0 },
          animate: { x: [0, 1.5, 0], transition: T }
        }}
      />
    </AnimatedIconBase>
  )
}
