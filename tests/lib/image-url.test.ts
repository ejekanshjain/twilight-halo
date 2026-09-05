import { describe, expect, test } from 'bun:test'
import {
  canPersistImageValue,
  isDataImageUrl,
  isR2ObjectKey,
  isStoredImageValue
} from '~/lib/image-url'
import {
  assertPersistableImageValue,
  isR2Configured,
  isR2Key,
  resolveImageUrl
} from '~/lib/storage'

const R2_KEY = 'uploads/restaurants/restaurant_abc/logo.png'
const DATA_URL = 'data:image/png;base64,abc'

describe('image value format', () => {
  test('accepts owned-upload keys and data image URLs', () => {
    expect(isR2ObjectKey(R2_KEY)).toBe(true)
    expect(isR2ObjectKey('uploads/restaurants/restaurant_abc/dish.webp')).toBe(
      true
    )
    expect(isDataImageUrl(DATA_URL)).toBe(true)
    expect(isDataImageUrl('data:image/jpeg;base64,////')).toBe(true)
    expect(isStoredImageValue(R2_KEY)).toBe(true)
    expect(isStoredImageValue(DATA_URL)).toBe(true)
  })

  test('rejects external URLs, scripts, and traversal', () => {
    expect(isR2ObjectKey('https://evil.example/photo.jpg')).toBe(false)
    expect(isR2ObjectKey('http://evil.example/photo.jpg')).toBe(false)
    expect(isR2ObjectKey('javascript:alert(1)')).toBe(false)
    expect(
      isR2ObjectKey('uploads/restaurants/restaurant_abc/../other/logo.png')
    ).toBe(false)
    expect(
      isR2ObjectKey('uploads/restaurants/restaurant_abc/logo.gif.exe')
    ).toBe(false)
    expect(isDataImageUrl('data:text/html;base64,PHNjcmlwdD4=')).toBe(false)
    expect(isDataImageUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false)
    expect(isStoredImageValue('https://evil.example/photo.jpg')).toBe(false)
  })

  test('data URLs persist only when R2 is off; keys persist in both modes', () => {
    expect(canPersistImageValue(R2_KEY, true)).toBe(true)
    expect(canPersistImageValue(R2_KEY, false)).toBe(true)
    expect(canPersistImageValue(DATA_URL, false)).toBe(true)
    expect(canPersistImageValue(DATA_URL, true)).toBe(false)
    expect(canPersistImageValue('https://evil.example/photo.jpg', false)).toBe(
      false
    )
    expect(canPersistImageValue('https://evil.example/photo.jpg', true)).toBe(
      false
    )
  })
})

describe('isR2Key and resolveImageUrl', () => {
  test('isR2Key no longer treats arbitrary strings as keys', () => {
    expect(isR2Key(R2_KEY)).toBe(true)
    expect(isR2Key('https://cdn.example.com/x.jpg')).toBe(false)
    expect(isR2Key(DATA_URL)).toBe(false)
    expect(isR2Key('http://evil.example/x.jpg')).toBe(false)
    expect(isR2Key('javascript:alert(1)')).toBe(false)
  })

  test('resolveImageUrl drops scripts and non-image data URLs', () => {
    expect(resolveImageUrl(DATA_URL)).toBe(DATA_URL)
    expect(resolveImageUrl('https://images.unsplash.com/photo-1')).toBe(
      'https://images.unsplash.com/photo-1'
    )
    expect(resolveImageUrl('javascript:alert(1)')).toBeNull()
    expect(resolveImageUrl('data:text/html;base64,PHNjcmlwdD4=')).toBeNull()
    expect(resolveImageUrl('http://evil.example/x.jpg')).toBeNull()
  })

  test('assertPersistableImageValue matches the R2 mode', () => {
    expect(() => assertPersistableImageValue(R2_KEY)).not.toThrow()
    expect(() => assertPersistableImageValue('')).not.toThrow()
    expect(() => assertPersistableImageValue(null)).not.toThrow()
    if (isR2Configured()) {
      expect(() => assertPersistableImageValue(DATA_URL)).toThrow()
    } else {
      expect(() => assertPersistableImageValue(DATA_URL)).not.toThrow()
    }
  })
})
