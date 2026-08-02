'use client'

import {
  Loader2,
  Moon,
  RotateCcw,
  Save,
  ShoppingBasket,
  Sun
} from 'lucide-react'
import { useAction } from 'next-safe-action/hooks'
import { ComponentType, useRef, useState } from 'react'
import { updateRestaurantThemeAction } from '~/app/(app)/actions/restaurants'
import { Button } from '~/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '~/components/ui/tabs'
import {
  DARK_DEFAULTS,
  DEFAULT_RADIUS,
  LIGHT_DEFAULTS,
  type RestaurantTheme,
  type ThemeColorKey,
  type ThemeColors
} from '~/lib/theme'
import {
  toastActionError,
  toastInfoMessage,
  toastSuccessMessage
} from '~/lib/toast-message'
import { AiThemeGenerator } from './ai-theme-generator'

/** Drop blank/partial colour overrides so optional hex fields stay valid. */
function compactThemeColors(colors: ThemeColors): ThemeColors {
  return Object.fromEntries(
    Object.entries(colors).filter(([, value]) => value.trim() !== '')
  ) as ThemeColors
}

type ColorEntry = { key: ThemeColorKey; label: string }
type ColorGroup = {
  id: string
  title: string
  description: string
  icon: ComponentType<{ className?: string }>
  colors: ColorEntry[]
}

const COLOR_GROUPS: ColorGroup[] = [
  {
    id: 'base',
    title: 'Base',
    description: 'Page background and body text',
    icon: ({ className }) => (
      <svg
        className={className}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
      >
        <rect x="3" y="3" width="18" height="18" rx="2" />
      </svg>
    ),
    colors: [
      { key: 'background', label: 'Background' },
      { key: 'foreground', label: 'Text' }
    ]
  },
  {
    id: 'card',
    title: 'Card',
    description: 'Card surfaces and their text',
    icon: ({ className }) => (
      <svg
        className={className}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
      >
        <rect x="2" y="5" width="20" height="14" rx="2" />
      </svg>
    ),
    colors: [
      { key: 'card', label: 'Card' },
      { key: 'card-foreground', label: 'Card Text' }
    ]
  },
  {
    id: 'primary',
    title: 'Primary',
    description: 'Main brand color: used on buttons and key actions',
    icon: ({ className }) => (
      <svg
        className={className}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
      >
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="3" fill="currentColor" />
      </svg>
    ),
    colors: [
      { key: 'primary', label: 'Primary' },
      { key: 'primary-foreground', label: 'On Primary' }
    ]
  },
  {
    id: 'secondary',
    title: 'Secondary',
    description: 'Secondary buttons and UI elements',
    icon: ({ className }) => (
      <svg
        className={className}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
      >
        <circle cx="12" cy="12" r="9" />
      </svg>
    ),
    colors: [
      { key: 'secondary', label: 'Secondary' },
      { key: 'secondary-foreground', label: 'On Secondary' }
    ]
  },
  {
    id: 'muted',
    title: 'Muted',
    description: 'Subdued backgrounds and placeholder text',
    icon: ({ className }) => (
      <svg
        className={className}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path d="M4 6h16M4 12h10M4 18h6" strokeLinecap="round" />
      </svg>
    ),
    colors: [
      { key: 'muted', label: 'Muted' },
      { key: 'muted-foreground', label: 'Muted Text' }
    ]
  },
  {
    id: 'accent',
    title: 'Accent',
    description: 'Hover states and highlighted items',
    icon: ({ className }) => (
      <svg
        className={className}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6z" />
      </svg>
    ),
    colors: [
      { key: 'accent', label: 'Accent' },
      { key: 'accent-foreground', label: 'On Accent' }
    ]
  },
  {
    id: 'borders',
    title: 'Borders & Focus',
    description: 'Input borders, dividers, and keyboard focus rings',
    icon: ({ className }) => (
      <svg
        className={className}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
      >
        <rect x="3" y="3" width="18" height="18" rx="2" strokeDasharray="4 2" />
      </svg>
    ),
    colors: [
      { key: 'border', label: 'Border' },
      { key: 'input', label: 'Input Border' },
      { key: 'ring', label: 'Focus Ring' }
    ]
  }
]

const RADIUS_PRESETS = [
  { label: 'Sharp', value: 0 },
  { label: 'Subtle', value: 0.3 },
  { label: 'Default', value: DEFAULT_RADIUS },
  { label: 'Rounded', value: 1 },
  { label: 'Pill', value: 1.5 }
]

function ColorInput({
  label,
  colorKey,
  value,
  defaultHex,
  onChange
}: {
  label: string
  colorKey: string
  value: string
  defaultHex: string
  onChange: (v: string) => void
}) {
  const pickerRef = useRef<HTMLInputElement>(null)
  const displayHex = value || defaultHex

  return (
    <div className="space-y-1.5">
      <p className="text-muted-foreground text-xs font-medium">{label}</p>
      <div
        className="border-border hover:border-ring/60 flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 transition-colors"
        onClick={() => pickerRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={e => e.key === 'Enter' && pickerRef.current?.click()}
        aria-label={`Pick ${label} color`}
      >
        <div className="relative h-6 w-6 shrink-0 overflow-hidden rounded-md border">
          <div
            className="absolute inset-0"
            style={{ backgroundColor: displayHex }}
          />
          <input
            ref={pickerRef}
            type="color"
            value={displayHex}
            onChange={e => onChange(e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-hidden="true"
            tabIndex={-1}
            data-color-key={colorKey}
          />
        </div>
        <input
          type="text"
          value={value}
          onChange={e => onChange(e.target.value)}
          onClick={e => e.stopPropagation()}
          placeholder={defaultHex}
          maxLength={7}
          className="min-w-0 flex-1 bg-transparent font-mono text-xs outline-none"
          aria-label={`${label} hex value`}
        />
        {!value && (
          <span className="text-muted-foreground shrink-0 text-[10px]">
            default
          </span>
        )}
      </div>
    </div>
  )
}

function Section({
  group,
  colors,
  defaults,
  onChange
}: {
  group: ColorGroup
  colors: ThemeColors
  defaults: Record<ThemeColorKey, string>
  onChange: (key: ThemeColorKey, value: string) => void
}) {
  const Icon = group.icon
  return (
    <section className="border-border bg-card rounded-lg border shadow-sm">
      <div className="grid gap-6 p-5 lg:grid-cols-[240px_1fr] lg:p-6">
        <div className="flex gap-3">
          <div className="bg-primary/10 text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
            <Icon className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">{group.title}</h2>
            <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
              {group.description}
            </p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {group.colors.map(({ key, label }) => (
            <ColorInput
              key={key}
              colorKey={key}
              label={label}
              value={colors[key] ?? ''}
              defaultHex={defaults[key]}
              onChange={v => onChange(key, v)}
            />
          ))}
        </div>
      </div>
    </section>
  )
}

function RadiusSection({
  value,
  onChange
}: {
  value: number
  onChange: (v: number) => void
}) {
  const numValue = value || DEFAULT_RADIUS

  return (
    <section className="border-border bg-card rounded-lg border shadow-sm">
      <div className="grid gap-6 p-5 lg:grid-cols-[240px_1fr] lg:p-6">
        <div className="flex gap-3">
          <div className="bg-primary/10 text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path d="M3 12V7a4 4 0 0 1 4-4h5" strokeLinecap="round" />
              <path d="M21 12v5a4 4 0 0 1-4 4h-5" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <h2 className="text-base font-semibold">Border Radius</h2>
            <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
              Controls the roundness of corners across the entire menu. Applies
              to both light and dark modes.
            </p>
          </div>
        </div>

        <div className="space-y-5">
          {/* Slider */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-muted-foreground text-xs font-medium">
                Radius
              </p>
              <span className="bg-muted text-foreground rounded-md px-2 py-0.5 font-mono text-xs">
                {numValue}rem
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={2}
              step={0.125}
              value={numValue}
              onChange={e => onChange(parseFloat(e.target.value))}
              className="accent-primary w-full cursor-pointer"
              aria-label="Border radius"
            />
            <div className="text-muted-foreground flex justify-between text-[10px]">
              <span>0</span>
              <span>0.5</span>
              <span>1</span>
              <span>1.5</span>
              <span>2rem</span>
            </div>
          </div>

          {/* Presets */}
          <div className="space-y-1.5">
            <p className="text-muted-foreground text-xs font-medium">Presets</p>
            <div className="flex flex-wrap gap-2">
              {RADIUS_PRESETS.map(preset => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => onChange(preset.value)}
                  className={`border-border flex items-center gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                    numValue === preset.value
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'hover:bg-accent hover:text-accent-foreground'
                  }`}
                >
                  {/* Mini visual preview of the radius */}
                  <span
                    className="h-4 w-4 border-2 border-current"
                    style={{
                      borderRadius: `${preset.value * 6}px`
                    }}
                  />
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Corner preview boxes */}
          <div className="flex items-end gap-3">
            {RADIUS_PRESETS.map(preset => (
              <div
                key={preset.value}
                className="flex flex-col items-center gap-1"
              >
                <div
                  className="bg-primary/20 border-primary/40 h-8 w-8 border-2"
                  style={{ borderRadius: `${preset.value * 8}px` }}
                />
                <span className="text-muted-foreground text-[9px]">
                  {preset.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

function LivePreview({
  colors,
  defaults,
  radius
}: {
  colors: ThemeColors
  defaults: Record<ThemeColorKey, string>
  radius: number
}) {
  const get = (key: ThemeColorKey) => colors[key] || defaults[key]
  const r = radius || DEFAULT_RADIUS
  const br = (factor = 1) => `${r * factor * 14}px`

  return (
    <section className="border-border bg-card rounded-lg border shadow-sm">
      <div className="grid gap-6 p-5 lg:grid-cols-[240px_1fr] lg:p-6">
        <div className="flex gap-3">
          <div className="bg-primary/10 text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
            <ShoppingBasket className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Live Preview</h2>
            <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
              A preview of how your menu will look with the current theme.
            </p>
          </div>
        </div>

        <div
          style={{
            backgroundColor: get('background'),
            color: get('foreground'),
            border: `1px solid ${get('border')}`,
            borderRadius: br(1.4),
            padding: '16px'
          }}
        >
          {/* Mini header */}
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-bold">Your Restaurant Menu</span>
            <span
              style={{
                backgroundColor: get('muted'),
                color: get('muted-foreground'),
                borderRadius: br(2.6),
                padding: '2px 8px',
                fontSize: '11px'
              }}
            >
              Table 4
            </span>
          </div>

          {/* Category pills */}
          <div className="mb-3 flex gap-1.5">
            {['Mains', 'Starters', 'Drinks'].map((cat, i) => (
              <span
                key={cat}
                style={{
                  borderRadius: br(2.6),
                  padding: '4px 12px',
                  fontSize: '11px',
                  fontWeight: 500,
                  ...(i === 0
                    ? {
                        backgroundColor: get('primary'),
                        color: get('primary-foreground')
                      }
                    : {
                        backgroundColor: get('secondary'),
                        color: get('secondary-foreground'),
                        border: `1px solid ${get('border')}`
                      })
                }}
              >
                {cat}
              </span>
            ))}
          </div>

          {/* Menu item card */}
          <div
            style={{
              backgroundColor: get('card'),
              color: get('card-foreground'),
              border: `1px solid ${get('border')}`,
              borderRadius: br(),
              padding: '12px'
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold">Margherita Pizza</p>
                <p
                  className="mt-0.5 truncate text-xs"
                  style={{ color: get('muted-foreground') }}
                >
                  Classic with mozzarella &amp; basil
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-bold">₹299</p>
                <button
                  style={{
                    backgroundColor: get('primary'),
                    color: get('primary-foreground'),
                    borderRadius: br(2.6),
                    padding: '3px 10px',
                    fontSize: '11px',
                    fontWeight: 500,
                    marginTop: '4px'
                  }}
                >
                  Add
                </button>
              </div>
            </div>
          </div>

          {/* Second item */}
          <div
            style={{
              backgroundColor: get('muted'),
              color: get('muted-foreground'),
              border: `1px solid ${get('border')}`,
              borderRadius: br(),
              padding: '10px 12px',
              marginTop: '8px',
              fontSize: '12px'
            }}
          >
            Paneer Tikka - ₹249
          </div>

          {/* Cart button */}
          <button
            style={{
              backgroundColor: get('primary'),
              color: get('primary-foreground'),
              borderRadius: br(),
              padding: '8px',
              width: '100%',
              marginTop: '12px',
              fontSize: '13px',
              fontWeight: 600
            }}
          >
            View Cart (2 items)
          </button>
        </div>
      </div>
    </section>
  )
}

export function ThemeEditor({
  restaurantId,
  initialTheme
}: {
  restaurantId: string
  initialTheme: RestaurantTheme
}) {
  const [lightColors, setLightColors] = useState<ThemeColors>(
    initialTheme.light ?? {}
  )
  const [darkColors, setDarkColors] = useState<ThemeColors>(
    initialTheme.dark ?? {}
  )
  const [radius, setRadius] = useState<number>(
    initialTheme.radius ?? DEFAULT_RADIUS
  )
  const [activeTab, setActiveTab] = useState<'light' | 'dark'>('light')

  const updateColor = (key: ThemeColorKey, value: string) => {
    const cleaned = value.trim()
    const apply = (prev: ThemeColors): ThemeColors => {
      if (!cleaned) {
        // Empty means "use default". Omit the key so optional hex schema accepts it.
        const next = { ...prev }
        delete next[key]
        return next
      }
      return { ...prev, [key]: cleaned }
    }
    if (activeTab === 'light') {
      setLightColors(apply)
    } else {
      setDarkColors(apply)
    }
  }

  const { execute, isExecuting } = useAction(updateRestaurantThemeAction, {
    onSuccess: () => toastSuccessMessage('Theme saved'),
    onError: ({ error }) => toastActionError(error, 'Failed to save theme')
  })

  const handleSave = () => {
    execute({
      restaurantId,
      theme: {
        light: compactThemeColors(lightColors),
        dark: compactThemeColors(darkColors),
        radius: radius || undefined
      }
    })
  }

  const handleReset = () => {
    if (activeTab === 'light') {
      setLightColors({})
    } else {
      setDarkColors({})
    }
    toastInfoMessage(
      `${activeTab === 'light' ? 'Light' : 'Dark'} mode reset to defaults. Save to apply.`
    )
  }

  const handleAiGenerated = (theme: RestaurantTheme) => {
    if (theme.light) setLightColors(theme.light)
    if (theme.dark) setDarkColors(theme.dark)
    if (theme.radius) setRadius(theme.radius)
  }

  return (
    <div className="space-y-5">
      <AiThemeGenerator
        restaurantId={restaurantId}
        onGenerated={handleAiGenerated}
      />

      {/* Radius sits above the tabs since it applies to both modes */}
      <RadiusSection value={radius} onChange={setRadius} />

      <Tabs
        value={activeTab}
        onValueChange={(v: string) => setActiveTab(v as 'light' | 'dark')}
      >
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger value="light" className="flex items-center gap-1.5">
            <Sun className="h-3.5 w-3.5" />
            Light Mode
          </TabsTrigger>
          <TabsTrigger value="dark" className="flex items-center gap-1.5">
            <Moon className="h-3.5 w-3.5" />
            Dark Mode
          </TabsTrigger>
        </TabsList>

        {(['light', 'dark'] as const).map(mode => (
          <TabsContent key={mode} value={mode} className="mt-5 space-y-5">
            <LivePreview
              colors={mode === 'light' ? lightColors : darkColors}
              defaults={mode === 'light' ? LIGHT_DEFAULTS : DARK_DEFAULTS}
              radius={radius}
            />
            {COLOR_GROUPS.map(group => (
              <Section
                key={group.id}
                group={group}
                colors={mode === 'light' ? lightColors : darkColors}
                defaults={mode === 'light' ? LIGHT_DEFAULTS : DARK_DEFAULTS}
                onChange={updateColor}
              />
            ))}
          </TabsContent>
        ))}
      </Tabs>

      <div className="bg-background/95 sticky bottom-0 flex items-center justify-between border-t py-4 backdrop-blur">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleReset}
          className="gap-1.5"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset {activeTab === 'light' ? 'Light' : 'Dark'} to Defaults
        </Button>
        <Button
          type="button"
          onClick={handleSave}
          disabled={isExecuting}
          className="h-10 gap-2"
        >
          {isExecuting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          Save Theme
        </Button>
      </div>
    </div>
  )
}
