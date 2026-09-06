/**
 * Seeded pseudo-random helpers for the demo data generator.
 *
 * The generator seeds this from the restaurant id and the demo rows already
 * present, so a first run on a given restaurant produces the same dataset every
 * time and a second run produces a different one. Tests rely on that: they
 * assert on the shape of a run, not on `Math.random`.
 */

/** Mulberry32: 32 bits of state, uniform enough for sample data. */
function mulberry32(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
}

/** FNV-1a over a string, for turning an id into a seed. */
export function hashSeed(value: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

export type Random = ReturnType<typeof createRandom>

export function createRandom(seed: number) {
  const next = mulberry32(seed)

  /** Whole number in `[min, max]`. */
  const int = (min: number, max: number) =>
    min + Math.floor(next() * (max - min + 1))

  return {
    next,
    int,
    /** True with probability `probability`. */
    chance: (probability: number) => next() < probability,
    /** One element of a non-empty list. */
    pick: <T>(items: readonly T[]): T => items[int(0, items.length - 1)]!,
    /** Up to `count` distinct elements, in list order. */
    sample: <T>(items: readonly T[], count: number): T[] => {
      const pool = items.slice()
      const taken: T[] = []
      while (taken.length < count && pool.length) {
        taken.push(pool.splice(int(0, pool.length - 1), 1)[0]!)
      }
      return taken
    }
  }
}
