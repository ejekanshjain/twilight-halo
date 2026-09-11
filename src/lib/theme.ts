export const THEME_COLOR_KEYS = [
  'background',
  'foreground',
  'card',
  'card-foreground',
  'popover',
  'popover-foreground',
  'primary',
  'primary-foreground',
  'secondary',
  'secondary-foreground',
  'muted',
  'muted-foreground',
  'accent',
  'accent-foreground',
  'border',
  'input',
  'ring'
] as const

export type ThemeColorKey = (typeof THEME_COLOR_KEYS)[number]
export type ThemeColors = Partial<Record<ThemeColorKey, string>>
export type RestaurantTheme = {
  light: ThemeColors
  dark: ThemeColors
  radius?: number
}

/** Menu defaults, mirroring the light tokens in globals.css. */
export const LIGHT_DEFAULTS: Record<ThemeColorKey, string> = {
  background: '#ffffff',
  foreground: '#0a0a0a',
  card: '#ffffff',
  'card-foreground': '#0a0a0a',
  popover: '#ffffff',
  'popover-foreground': '#0a0a0a',
  primary: '#d83f01',
  'primary-foreground': '#ffffff',
  secondary: '#f5f5f5',
  'secondary-foreground': '#171717',
  muted: '#f5f5f5',
  'muted-foreground': '#707070',
  accent: '#f5f5f5',
  'accent-foreground': '#171717',
  border: '#e5e5e5',
  input: '#e5e5e5',
  ring: '#d83f01'
}

/** Mirrors the dark tokens. `border` and `input` carry alpha there, flattened
    here over the card color. */
export const DARK_DEFAULTS: Record<ThemeColorKey, string> = {
  background: '#0a0a0a',
  foreground: '#fafafa',
  card: '#171717',
  'card-foreground': '#fafafa',
  popover: '#171717',
  'popover-foreground': '#fafafa',
  primary: '#fe5b28',
  'primary-foreground': '#0a0a0a',
  secondary: '#262626',
  'secondary-foreground': '#fafafa',
  muted: '#262626',
  'muted-foreground': '#a1a1a1',
  accent: '#262626',
  'accent-foreground': '#fafafa',
  border: '#2e2e2e',
  input: '#3a3a3a',
  ring: '#fe5b28'
}

export const DEFAULT_RADIUS = 0.625

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/

export function buildThemeCss(theme: RestaurantTheme): string {
  const toCss = (colors: ThemeColors, extraVars?: string) => {
    const colorLines = Object.entries(colors)
      .filter(
        entry => typeof entry[1] === 'string' && HEX_COLOR_RE.test(entry[1])
      )
      .map(([k, v]) => `  --${k}: ${v};`)
    if (extraVars) colorLines.unshift(extraVars)
    return colorLines.join('\n')
  }

  const radiusLine =
    typeof theme.radius === 'number' && Number.isFinite(theme.radius)
      ? `  --radius: ${theme.radius}rem;`
      : ''

  const lightCss = toCss(theme.light, radiusLine)
  const darkCss = toCss(theme.dark)

  // Scope to the document root rather than a subtree. The menu page injects
  // this <style> on its own, so :root only ever overrides shadcn's defaults on
  // the customer menu. Crucially, this lets portaled UI (dialogs, sheets,
  // dropdowns, and toasts. Radix mounts them on <body>, outside the menu's React
  // tree, so they inherit the custom palette rather than the black and white fallback.
  const parts: string[] = []
  if (lightCss) parts.push(`:root {\n${lightCss}\n}`)
  if (darkCss) parts.push(`.dark {\n${darkCss}\n}`)
  return parts.join('\n')
}

export function hasThemeColors(
  theme: RestaurantTheme | null | undefined
): boolean {
  if (!theme) return false
  return (
    Object.values(theme.light).some(Boolean) ||
    Object.values(theme.dark).some(Boolean) ||
    !!theme.radius
  )
}
