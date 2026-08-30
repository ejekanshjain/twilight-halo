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

// ============================================
// REQUEST ARRAY BOUNDS
// ============================================

/*
 * Ceilings for arrays that reach SQL, either as an `IN (…)` list or as the rows
 * of a multi-row `INSERT`. Postgres encodes a statement's bind-parameter count
 * as an int16, so anything past 65535 parameters fails outright, and the query
 * plan degrades long before that. An unbounded array also builds in memory on
 * the server first, which is the cheaper thing to break.
 */

/* Values accepted in one list-filter array, e.g. status or city facets */
export const MAX_FILTER_VALUES = 100

/* Line items accepted on a single staff-created order */
export const MAX_ORDER_ITEMS = 100

/* Add-ons accepted on a single order or cart line item */
export const MAX_LINE_ITEM_ADD_ONS = 50

/* Images accepted on a single menu item */
export const MAX_MENU_ITEM_IMAGES = 10

/* Tables created with a new restaurant in one request */
export const MAX_INITIAL_TABLES = 200

/* Menu items seeded with a new restaurant in one request */
export const MAX_INITIAL_MENU_ITEMS = 500

/* Order rows returned for a report's CSV export. Bounds response size while
   still covering a 366-day window for an active restaurant. */
export const MAX_REPORT_ROWS = 5000

// ============================================
// MONEY AND TAX BOUNDS
// ============================================

/**
 * Ceiling for a single tax rate percentage.
 * Matches real-world VAT/GST components and catches digit typos such as 250 for 25.
 * Column is decimal(10,4); this is far below its hard max of 999999.9999.
 */
export const MAX_TAX_RATE_PERCENT = 100

/**
 * Ceiling for money amounts stored as decimal(18,8).
 * Column hard max is 9999999999.99999999; this value stays inside both that
 * limit and JS Number precision (the full 8-scale max rounds to 1e10 in IEEE-754).
 */
export const MAX_MONEY_AMOUNT = 9_999_999_999.99

// ============================================
// PAYMENT DATE BOUNDS
// ============================================

/**
 * How far back a payment `receivedAt` may be set.
 * Covers late booking within a leap fiscal year without reopening older GST filings.
 */
export const MAX_PAYMENT_BACKDATE_DAYS = 366

/**
 * How far ahead a payment `receivedAt` may be set.
 * Covers scheduled/advance settlements without opening a full future fiscal period.
 */
export const MAX_PAYMENT_FUTURE_DAYS = 30

// ============================================
// DASHBOARD RANGE BOUNDS
// ============================================

/**
 * Hard cap on dashboard `from`/`to` spans (leap year).
 */
export const MAX_DASHBOARD_RANGE_DAYS = 366
export const MAX_DASHBOARD_RANGE_MS = MAX_DASHBOARD_RANGE_DAYS * 86_400_000
