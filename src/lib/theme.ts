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

/** Hex approximations of the default oklch values in globals.css */
export const LIGHT_DEFAULTS: Record<ThemeColorKey, string> = {
  background: '#ffffff',
  foreground: '#212121',
  card: '#ffffff',
  'card-foreground': '#212121',
  popover: '#ffffff',
  'popover-foreground': '#212121',
  primary: '#2e2e2e',
  'primary-foreground': '#fafafa',
  secondary: '#f7f7f7',
  'secondary-foreground': '#2e2e2e',
  muted: '#f7f7f7',
  'muted-foreground': '#808080',
  accent: '#f7f7f7',
  'accent-foreground': '#2e2e2e',
  border: '#eaeaea',
  input: '#eaeaea',
  ring: '#b5b5b5'
}

export const DARK_DEFAULTS: Record<ThemeColorKey, string> = {
  background: '#212121',
  foreground: '#fafafa',
  card: '#2e2e2e',
  'card-foreground': '#fafafa',
  popover: '#2e2e2e',
  'popover-foreground': '#fafafa',
  primary: '#eaeaea',
  'primary-foreground': '#2e2e2e',
  secondary: '#3d3d3d',
  'secondary-foreground': '#fafafa',
  muted: '#3d3d3d',
  'muted-foreground': '#b5b5b5',
  accent: '#3d3d3d',
  'accent-foreground': '#fafafa',
  border: '#2e2e2e',
  input: '#363636',
  ring: '#808080'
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
