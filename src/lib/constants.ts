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

/* Quantity on one cart line, staff-placed order line, or edited order line */
export const MAX_ORDER_ITEM_QUANTITY = 99

/* Add-ons accepted on a single order or cart line item */
export const MAX_LINE_ITEM_ADD_ONS = 50

/* Images accepted on a single menu item, enforced by the form and the action */
export const MAX_MENU_ITEM_IMAGES = 5

/* Add-on groups one menu item can offer, e.g. Size, Toppings, Spice level */
export const MAX_ADD_ON_GROUPS_PER_ITEM = 10

/* Options inside one add-on group */
export const MAX_ADD_ONS_PER_GROUP = 10

/* Tables created with a new restaurant in one request */
export const MAX_INITIAL_TABLES = 200

/* Menu items seeded with a new restaurant in one request */
export const MAX_INITIAL_MENU_ITEMS = 500

/* Trial plans granted to one user across restaurants they create */
export const MAX_TRIALS_PER_USER = 5

/* New invitations one restaurant can send in a rolling hour */
export const MAX_INVITATIONS_PER_RESTAURANT_PER_HOUR = 10

/* Resends one restaurant can send in a rolling hour */
export const MAX_INVITATION_RESENDS_PER_RESTAURANT_PER_HOUR = 10

/* Minimum wait between emails for the same pending invitation */
export const INVITATION_RESEND_COOLDOWN_MINUTES = 15
export const INVITATION_RESEND_COOLDOWN_MS =
  INVITATION_RESEND_COOLDOWN_MINUTES * 60 * 1000

/* New invitations one account can create across restaurants in a rolling day */
export const MAX_INVITATIONS_PER_USER_PER_DAY = 30

/* Rolling windows for invitation send caps */
export const INVITATION_HOURLY_WINDOW_HOURS = 1
export const INVITATION_HOURLY_WINDOW_MS =
  INVITATION_HOURLY_WINDOW_HOURS * 60 * 60 * 1000
export const INVITATION_DAILY_WINDOW_HOURS = 24
export const INVITATION_DAILY_WINDOW_MS =
  INVITATION_DAILY_WINDOW_HOURS * 60 * 60 * 1000

/* AI theme generations allowed per restaurant in a rolling 24-hour window */
export const MAX_THEME_GENERATIONS_PER_DAY = 5

/* Menu photo imports allowed per user in a rolling 24-hour window */
export const MAX_MENU_IMPORTS_PER_DAY = 3

/* Length of the AI generation and menu-import quota window */
export const AI_DAILY_WINDOW_HOURS = 24
export const AI_DAILY_WINDOW_MS = AI_DAILY_WINDOW_HOURS * 60 * 60 * 1000

/* Item rows the Items report returns for one range, best sellers first. The
   response includes the uncapped item count so the UI can say when it cut rows. */
export const MAX_REPORT_ROWS = 5000

// ============================================
// TEXT AND INTEGER INPUT BOUNDS
// ============================================

/** Long free-text fields (menu descriptions, tax class notes) */
export const MAX_DESCRIPTION_LENGTH = 2_000

/**
 * Image value ceiling.
 * Covers R2 object keys and base64 data URLs for the max upload size.
 */
export const MAX_IMAGE_URL_LENGTH =
  Math.ceil(MAX_FILE_SIZE_BYTES * (4 / 3)) + 64

/** Address line columns (varchar without an explicit length in schema) */
export const MAX_ADDRESS_LINE_LENGTH = 255

/** restaurants.city / restaurants.state / invoice restaurant_* mirrors */
export const MAX_CITY_LENGTH = 100
export const MAX_STATE_LENGTH = 100

/** restaurants.postal_code */
export const MAX_POSTAL_CODE_LENGTH = 20

/** Indian GSTIN is 15 characters */
export const MAX_GSTIN_LENGTH = 15

/** Indian PAN is 10 characters */
export const MAX_PAN_LENGTH = 10

/** URL slug for restaurants */
export const MAX_SLUG_LENGTH = 64

/** Characters and length of the random code in each table's menu link */
export const TABLE_CODE_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'
export const TABLE_CODE_LENGTH = 12

/**
 * The seeded sample table that the homepage menu link and the product video
 * open. Its code is public on purpose, unlike every other table's.
 */
export const DEMO_TABLE = {
  restaurantSlug: 'the-green-fork',
  code: 'k7p2xq9m4tz8'
} as const

/**
 * Seats at one table. Far below int4 max; catches paste typos such as 9999999999.
 */
export const MAX_TABLE_CAPACITY = 500

/**
 * sortOrder on menu items, categories, and similar ordered lists.
 * Negative values pin a row in front; both ends stay inside int4.
 */
export const MIN_SORT_ORDER = -1_000_000
export const MAX_SORT_ORDER = 1_000_000

/** Customer notes, payment notes, void/refund reasons */
export const MAX_SHORT_NOTES_LENGTH = 1_000

/** Guest checkout order notes (shorter than staff notes) */
export const MAX_CHECKOUT_NOTES_LENGTH = 500

/** Feedback and order-review comments */
export const MAX_COMMENT_LENGTH = 3_000

/** Support ticket bodies and marketing contact messages */
export const MAX_MESSAGE_LENGTH = 5_000

/** AI theme generator prompt */
export const MAX_THEME_PROMPT_LENGTH = 500

/** Payment reference / external id fields */
export const MAX_PAYMENT_REFERENCE_LENGTH = 255

/** Customer tax id snapshot on invoices */
export const MAX_CUSTOMER_TAX_NUMBER_LENGTH = 50

/** Star ratings on feedback and order reviews */
export const MIN_RATING = 1
export const MAX_RATING = 5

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
 * Ceiling for a percentage charge, such as a service charge.
 * A charge that doubled the bill is a typo, not a policy.
 */
export const MAX_CHARGE_PERCENT = 100

/**
 * Charges one restaurant can offer, and the ceiling for the charge list an
 * order action accepts.
 */
export const MAX_CHARGES_PER_RESTAURANT = 20

/**
 * Ceiling for money amounts stored as numeric(18,4).
 * The column accepts up to 99999999999999.9999. This value stays far inside
 * that and inside the 15 significant digits a JS Number holds exactly, so
 * dashboard aggregates that read money as numbers stay exact.
 */
export const MAX_MONEY_AMOUNT = 9_999_999_999.99

/**
 * ISO 4217 allows at most 4 fraction digits (CLF). Payment strings may not
 * carry more than this; the invoice currency may require fewer.
 */
export const MAX_CURRENCY_FRACTION_DIGITS = 4

// ============================================
// PAYMENT DATE BOUNDS
// ============================================

/**
 * How far back a payment `receivedAt` may be set.
 * Same-month corrections only; older dates would rewrite closed report periods.
 */
export const MAX_PAYMENT_BACKDATE_DAYS = 30

/**
 * How far ahead a payment `receivedAt` may be set.
 * Covers scheduled/advance settlements without opening a full future fiscal period.
 */
export const MAX_PAYMENT_FUTURE_DAYS = 30

// ============================================
// DASHBOARD RANGE BOUNDS
// ============================================

/**
 * Hard cap on dashboard calendar days (one leap year).
 */
export const MAX_DASHBOARD_RANGE_DAYS = 366
export const MAX_DASHBOARD_RANGE_MS = MAX_DASHBOARD_RANGE_DAYS * 86_400_000

// ============================================
// TABLE QR CODES
// ============================================

/** Rendered size of a table QR in the dashboard dialog, in pixels. */
export const QR_CODE_SIZE = 200

/** Downloaded table QR PNG size, in pixels. */
export const QR_CODE_DOWNLOAD_SIZE = 1000

/**
 * Center-logo size as a fraction of the QR.
 * Level H recovers about 30% of modules; 25% of width is about 6% of area.
 */
export const QR_CODE_LOGO_RATIO = 0.25

export const QR_CODE_LOGO_SIZE = Math.round(QR_CODE_SIZE * QR_CODE_LOGO_RATIO)

// ============================================
// AI TOOL CONNECTIONS (MCP)
// ============================================

/** Path of the MCP endpoint that ChatGPT, Claude, and other AI tools call. */
export const MCP_PATH = '/api/mcp'

/** Page where you approve an AI tool's request to read restaurant data. */
export const MCP_CONSENT_PATH = '/connect'

/** The one OAuth scope AI tools receive: read-only restaurant data. */
export const MCP_READ_SCOPE = 'restaurant:read'

/** AI tools identify themselves with a metadata URL, so allow URL-length IDs. */
export const MAX_OAUTH_CLIENT_ID_LENGTH = 2048

// ============================================
// ANALYTICS CONFIGURATION
// ============================================

/** Cookie name for storing the visitor's analytics choice */
export const ANALYTICS_CONSENT_COOKIE_NAME = 'analytics_consent'

/** Months before a visitor is asked for their analytics choice again */
export const ANALYTICS_CONSENT_MONTHS = 6

/** Analytics consent cookie expiration time in seconds */
export const ANALYTICS_CONSENT_COOKIE_MAX_AGE =
  60 * 60 * 24 * 30 * ANALYTICS_CONSENT_MONTHS

/** Pages Google Analytics may run on. Every other page stays untracked. */
export const ANALYTICS_TRACKED_PATHS = [
  '/',
  '/pricing',
  '/contact-us',
  '/privacy',
  '/terms'
] as const

/** Sections Google Analytics may run on, including every page below them */
export const ANALYTICS_TRACKED_SECTIONS = ['/docs'] as const

/** Query parameters sent to Google. Every other parameter is removed. */
export const ANALYTICS_ALLOWED_QUERY_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'gclid'
] as const

/** Page depth, in percent, that counts as a visitor reading to the end */
export const ANALYTICS_SCROLL_DEPTH_PERCENT = 90

/** Wait before reading the page title, which updates after the address does */
export const ANALYTICS_PAGE_VIEW_DELAY_MS = 100

/** Event names, matching Google's own so reports read the same */
export const ANALYTICS_EVENTS = {
  pageView: 'page_view',
  scroll: 'scroll',
  fileDownload: 'file_download',
  videoStart: 'video_start',
  generateLead: 'generate_lead'
} as const

/** Social sign-in options, in the order the sign-in page shows them */
export const SOCIAL_PROVIDERS = ['google', 'github'] as const

export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number]

/** How long `G` waits for the letter that names a page */
export const GO_TO_TIMEOUT_MS = 1500

/** Digits typed closer together than this form one table number */
export const TABLE_NUMBER_TIMEOUT_MS = 1000

/** How long the Undo button stays on screen after an order moves */
export const UNDO_TOAST_MS = 8000

/** Moves older than this no longer answer to Undo, so a stray Z is harmless */
export const UNDO_MAX_AGE_MS = 5 * 60 * 1000
