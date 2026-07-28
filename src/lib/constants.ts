/**
 * @fileoverview Application-wide constants for configuration and validation.
 *
 * Centralized constants used across the application for cart limits,
 * session configuration, and feature flags.
 *
 * @module lib/constants
 */

// ============================================
// CART CONFIGURATION
// ============================================

/** Maximum quantity allowed for a single cart item */
export const MAX_CART_ITEM_QUANTITY = 20

/** Maximum total number of items in cart (different items) */
export const MAX_CART_TOTAL_ITEMS = 20

// ============================================
// GUEST SESSION CONFIGURATION
// ============================================

/* Cookie name for storing guest session IDs */
export const GUEST_SESSION_COOKIE_NAME = 'guest_session_id'

/* Guest session cookie expiration time: 365 days */
export const GUEST_SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 365

// ============================================
// CART SESSION CONFIGURATION
// ============================================

/** Cookie name for storing cart session IDs */
export const CART_SESSION_COOKIE_NAME = 'cart_session_id'

/** Cart session cookie expiration time: 1 day */
export const CART_COOKIE_MAX_AGE = 60 * 60 * 24

// ============================================
// R2 STORAGE CONFIGURATION
// ============================================

/* Presigned URL TTL in seconds */
export const PRESIGNED_URL_TTL_SECONDS = 900 // 15 min to complete the upload

/* Temp cleanup threshold in milliseconds */
export const TEMP_CLEANUP_THRESHOLD_MS = 2 * 60 * 60 * 1000 // 2 hours

/* Maximum file size in MB */
export const MAX_FILE_SIZE_MB = 5

/* Maximum file size in bytes */
export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024

/* MIME types the R2 presigned-upload flow accepts, mapped to the extension stored on the object key */
export const R2_UPLOAD_EXTENSION_BY_MIME_TYPE = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif'
} as const

export type R2UploadMimeType = keyof typeof R2_UPLOAD_EXTENSION_BY_MIME_TYPE

// ============================================
// MENU IMPORT CONFIGURATION
// ============================================

/* Maximum number of images accepted per menu-digitization request */
export const MAX_MENU_IMPORT_IMAGES = 10

/* Accepted MIME types for menu-digitization images */
export const MENU_IMPORT_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/jpg'
] as const
