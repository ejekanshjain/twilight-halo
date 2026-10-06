import { describe, expect, test } from 'bun:test'
import { buildThemeCss, hasThemeColors } from '~/lib/theme'

describe('buildThemeCss', () => {
  test('drops non-hex color values instead of interpolating them raw', () => {
    const css = buildThemeCss({
      light: {
        primary: '#ff0000',
        background: '</style><script>alert(1)</script>'
      },
      dark: {}
    })

    expect(css).toContain('--primary: #ff0000;')
    expect(css).not.toContain('<script>')
    expect(css).not.toContain('</style>')
  })

  test('drops a non-numeric radius instead of interpolating it raw', () => {
    const css = buildThemeCss({
      light: { primary: '#ff0000' },
      dark: {},
      // @ts-expect-error simulating malformed/legacy data reaching the sink
      radius: '0; } </style><script>alert(1)</script>'
    })

    expect(css).not.toContain('--radius')
    expect(css).not.toContain('<script>')
  })

  test('emits a valid numeric radius', () => {
    const css = buildThemeCss({
      light: { primary: '#ff0000' },
      dark: {},
      radius: 0.5
    })

    expect(css).toContain('--radius: 0.5rem;')
  })
})

describe('hasThemeColors', () => {
  test('is false with no theme, empty palettes, and no radius', () => {
    expect(hasThemeColors(null)).toBe(false)
    expect(hasThemeColors(undefined)).toBe(false)
    expect(hasThemeColors({ light: {}, dark: {} })).toBe(false)
  })

  test('is true when a colour or a radius is set', () => {
    expect(hasThemeColors({ light: { primary: '#d83f01' }, dark: {} })).toBe(
      true
    )
    expect(hasThemeColors({ light: {}, dark: { background: '#0a0a0a' } })).toBe(
      true
    )
    expect(hasThemeColors({ light: {}, dark: {}, radius: 0.5 })).toBe(true)
  })
})
