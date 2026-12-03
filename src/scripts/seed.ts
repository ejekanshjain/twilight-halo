/**
 * @fileoverview Database seed script for the platform.
 *
 * This script creates a complete starter dataset for local development:
 *
 * - Users (admin + users)
 * - Restaurants and ownership mapping
 * - Restaurant dining tables
 * - Tax classes and tax rates (Sales Tax + GST)
 * - Menu categories and menu items
 * - Item images (fetched from Unsplash at runtime and stored as data URLs)
 * - Add-on groups and add-ons
 * - the configured days of sample orders, invoices, payments, refunds, and live sessions,
 *   only when asked for with `--demo`
 *
 * Remote seed images are downloaded before the transaction starts. Failed
 * downloads are skipped so the seed never persists bare https URLs.
 * A successful run inserts a row into `seed_runs`; later runs no-op when that
 * marker exists. Reset the database to seed again.
 * All inserts then run inside a single transaction for atomicity.
 * If any insert fails, every change in this run is rolled back.
 */

import { db } from '~/db'
import {
  menuCategoriesTable,
  menuItemAddOnGroupsTable,
  menuItemAddOnsTable,
  menuItemImagesTable,
  menuItemsTable,
  planPricesTable,
  plansTable,
  restaurantChargesTable,
  restaurantsTable,
  restaurantTablesTable,
  restaurantUsersTable,
  SEED_RUN_MARKER_ID,
  seedRunsTable,
  subscriptionsTable,
  taxClassesTable,
  taxRatesTable,
  usersTable
} from '~/db/schema'
import {
  DEMO_TABLE,
  MAX_FILE_SIZE_BYTES,
  R2_UPLOAD_EXTENSION_BY_MIME_TYPE,
  type R2UploadMimeType
} from '~/lib/constants'
import { generateDemoData } from '~/lib/demo-data/generate'

export type SeedOptions = {
  /**
   * Generate the configured days of sample trading data per restaurant, as
   * `~/lib/demo-data` does for the Settings buttons. Off by default.
   */
  demoData?: boolean
}

const ALLOWED_SEED_IMAGE_MIME_TYPES = new Set<string>(
  Object.keys(R2_UPLOAD_EXTENSION_BY_MIME_TYPE)
)

/** Caps Unsplash downloads so seeded data URLs stay under the upload size limit. */
function withSeedImageParams(url: string): string {
  const parsed = new URL(url)
  if (
    parsed.hostname !== 'images.unsplash.com' &&
    parsed.hostname !== 'plus.unsplash.com'
  ) {
    return url
  }
  if (!parsed.searchParams.has('w')) parsed.searchParams.set('w', '640')
  if (!parsed.searchParams.has('q')) parsed.searchParams.set('q', '70')
  if (!parsed.searchParams.has('fm')) parsed.searchParams.set('fm', 'jpg')
  return parsed.toString()
}

function normalizeSeedImageMime(
  header: string | null
): R2UploadMimeType | null {
  if (!header) return null
  const mime = header.split(';')[0]!.trim().toLowerCase()
  if (mime === 'image/jpg') return 'image/jpeg'
  if (ALLOWED_SEED_IMAGE_MIME_TYPES.has(mime)) return mime as R2UploadMimeType
  return null
}

/**
 * Downloads a remote seed image and returns a data URL that passes image
 * validation. Returns null when the download fails, the MIME type is
 * unsupported, or the body exceeds {@link MAX_FILE_SIZE_BYTES}.
 */
async function fetchImageAsDataUrl(
  url: string
): Promise<{ dataUrl: string; bytes: number } | null> {
  try {
    const response = await fetch(withSeedImageParams(url))
    if (!response.ok) return null

    const mime = normalizeSeedImageMime(response.headers.get('content-type'))
    if (!mime) return null

    const buffer = Buffer.from(await response.arrayBuffer())
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_FILE_SIZE_BYTES) {
      return null
    }

    return {
      dataUrl: `data:${mime};base64,${buffer.toString('base64')}`,
      bytes: buffer.byteLength
    }
  } catch {
    return null
  }
}

function formatSeedImageBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** Resolves each unique URL to a data URL. Failed downloads are omitted. */
async function resolveSeedImageUrls(
  urls: readonly string[]
): Promise<Map<string, string>> {
  const unique = [...new Set(urls)]
  const settled = await Promise.all(
    unique.map(async url => {
      const result = await fetchImageAsDataUrl(url)
      return result ? ([url, result.dataUrl, result.bytes] as const) : null
    })
  )

  const images = new Map<string, string>()
  let totalBytes = 0
  for (const entry of settled) {
    if (!entry) continue
    images.set(entry[0], entry[1])
    totalBytes += entry[2]
  }

  console.info(
    `Seed images: downloaded ${formatSeedImageBytes(totalBytes)} across ${images.size} of ${unique.length} URLs`
  )

  return images
}

/** Unsplash source URLs. Resolved to data URLs before inserts. */
const SEED_IMAGE_URLS = [
  // Restaurant logos
  'https://images.unsplash.com/photo-1513104890138-7c749659a591',
  'https://images.unsplash.com/photo-1501443762994-82bd5dace89a',
  'https://images.unsplash.com/photo-1512621776951-a57141f2eefd',
  // Category images
  'https://images.unsplash.com/photo-1541529086526-db283c563270',
  'https://images.unsplash.com/photo-1574071318508-1cdbab80d002',
  'https://images.unsplash.com/photo-1546793665-c74683f339c1',
  'https://images.unsplash.com/photo-1563379926898-05f4575a45d8',
  'https://images.unsplash.com/photo-1551024601-bec78aea704b',
  'https://images.unsplash.com/photo-1576107232684-1279f390859f',
  'https://images.unsplash.com/photo-1544145945-f90425340c7e',
  'https://images.unsplash.com/photo-1497034825429-c343d7c6a68f',
  'https://images.unsplash.com/photo-1523677011781-c91d1bbe2f9e',
  'https://images.unsplash.com/photo-1514849302-984523450cf4',
  'https://images.unsplash.com/photo-1553787499-6f9133860278',
  'https://images.unsplash.com/photo-1606491956689-2ea866880c84',
  'https://images.unsplash.com/photo-1504754524776-8f4f37790ca0',
  'https://images.unsplash.com/photo-1476718406336-bb5a9690ee2a',
  'https://images.unsplash.com/photo-1493770348161-369560ae357d',
  'https://images.unsplash.com/photo-1488477181946-6428a0291777',
  // Menu item images
  'https://images.unsplash.com/photo-1619535860434-ba1d8fa12536',
  'https://images.unsplash.com/photo-1572695157366-5e585ab2b69f',
  'https://images.unsplash.com/photo-1531749668029-2db88e4276c7',
  'https://images.unsplash.com/photo-1598023696416-0193a0bcd302',
  'https://images.unsplash.com/photo-1692737580547-b45bb4a02356',
  'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38',
  'https://images.unsplash.com/photo-1550304943-4f24f54ddde9',
  'https://images.unsplash.com/photo-1540420773420-3366772f4999',
  'https://images.unsplash.com/photo-1555949258-eb67b1ef0ceb',
  'https://images.unsplash.com/photo-1626844131082-256783844137',
  'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9',
  'https://images.unsplash.com/photo-1617305855058-336d24456869',
  'https://images.unsplash.com/photo-1573080496219-bb080dd4f877',
  'https://images.unsplash.com/photo-1639024471283-03518883512d',
  'https://images.unsplash.com/photo-1554866585-cd94860890b7',
  'https://images.unsplash.com/photo-1621263764928-df1444c5e859',
  'https://images.unsplash.com/photo-1580915411954-282cb1b0d780',
  'https://images.unsplash.com/photo-1570197788417-0e82375c9371',
  'https://images.unsplash.com/photo-1623065422902-30a2d299bbe4',
  'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5',
  'https://images.unsplash.com/photo-1624353365286-3f8d62daad51',
  'https://images.unsplash.com/photo-1629385701021-fcd568a743e8',
  'https://images.unsplash.com/photo-1579954115545-a95591f28bfc',
  'https://images.unsplash.com/photo-1572490122747-3968b75cc699',
  'https://images.unsplash.com/photo-1601050690597-df0568f70950',
  'https://images.unsplash.com/photo-1562376552-0d160a2f238d',
  'https://images.unsplash.com/photo-1568051243851-f9b136146e97',
  'https://images.unsplash.com/photo-1547592166-23ac45744acd',
  'https://images.unsplash.com/photo-1518013431117-eb1465fa5752',
  'https://images.unsplash.com/photo-1528735602780-2552fd46c7af',
  'https://images.unsplash.com/photo-1587248720327-8eb72564be1e',
  'https://images.unsplash.com/photo-1547496502-affa22d38842',
  'https://images.unsplash.com/photo-1510629954389-c1e0da47d414',
  'https://images.unsplash.com/photo-1551024506-0bccd828d307',
  'https://images.unsplash.com/photo-1621743478914-cc8a86d7e7b5'
] as const

/**
 * Main seeding entry point.
 *
 * Returns `{ skipped: true }` when `seed_runs` already has the marker row.
 *
 * Insert order is intentional to satisfy foreign key dependencies:
 *
 * 1. Users
 * 2. Restaurants
 * 3. Restaurant memberships
 * 4. Restaurant tables
 * 5. Tax classes and rates
 * 6. Menu categories
 * 7. Menu items
 * 8. Menu item images
 * 9. Add-on groups and add-ons
 * 10. Sample trading data, generated per restaurant when `demoData` is on
 * 11. Seed-run marker
 */
export async function seedDatabase(
  database: typeof db = db,
  options: SeedOptions = {}
): Promise<{ skipped: boolean }> {
  const { demoData = false } = options

  const [existingSeedRun] = await database
    .select({ id: seedRunsTable.id })
    .from(seedRunsTable)
    .limit(1)
  if (existingSeedRun) {
    return { skipped: true }
  }

  const today = new Date()
  const oneYearLater = new Date(today)
  oneYearLater.setUTCFullYear(oneYearLater.getUTCFullYear() + 1)

  // Download remote images outside the transaction so a slow Unsplash response
  // does not hold database locks. Lookups use the original URL as the key.
  const seedImages = await resolveSeedImageUrls(SEED_IMAGE_URLS)
  const seedImage = (url: string) => seedImages.get(url)

  // Wrap the entire seeding flow in one transaction (all-or-nothing behavior).
  await database.transaction(async tx => {
    // -------------------------------------------------------------------------
    // SECTION 1: Users
    // -------------------------------------------------------------------------

    // Create user IDs up front so they can be reused in mapping tables.
    const superadmin1Id = usersTable.id.defaultFn!()
    const superadmin2Id = usersTable.id.defaultFn!()

    const user1Id = usersTable.id.defaultFn!()
    const user2Id = usersTable.id.defaultFn!()
    const user3Id = usersTable.id.defaultFn!()

    // Seed two superadmin and three regular users, one owner per restaurant.
    await tx.insert(usersTable).values([
      {
        id: superadmin1Id,
        name: 'Ekansh Jain',
        email: 'ejekanshjain@gmail.com',
        emailVerified: true,
        role: 'superadmin'
      },
      {
        id: superadmin2Id,
        name: 'Yashasvi Jhala',
        email: 'yjhala58@gmail.com',
        emailVerified: true,
        role: 'superadmin'
      },
      {
        id: user1Id,
        name: 'John Doe',
        email: 'johndoe@example.com',
        role: 'user'
      },
      {
        id: user2Id,
        name: 'Jane Smith',
        email: 'janesmith@example.com',
        role: 'user'
      },
      {
        id: user3Id,
        name: 'Oliver Bennett',
        email: 'oliverbennett@example.com',
        role: 'user'
      }
    ])

    // Seed plans
    const plan1Id = plansTable.id.defaultFn!()
    const plan2Id = plansTable.id.defaultFn!()
    const plan3Id = plansTable.id.defaultFn!()
    const plan4Id = plansTable.id.defaultFn!()
    await tx.insert(plansTable).values([
      {
        id: plan1Id,
        name: 'Essentials Plan',
        code: 'essentials',
        description: 'Basic features for small restaurants',
        sortOrder: 0,
        maxTables: 20,
        maxMenuItems: 100,
        maxStaffUsers: 5,
        maxOrdersPerMonth: 0,
        maxStorageMb: 100,
        enableTheme: false,
        enableOrdering: false,
        enableInvoicing: false,
        enablePayments: false,
        enableAiTools: false
      },
      {
        id: plan2Id,
        name: 'Pro Plan',
        code: 'pro',
        description: 'Advanced features for growing restaurants',
        sortOrder: 1,
        popular: true,
        maxTables: 50,
        maxMenuItems: 200,
        maxStaffUsers: 20,
        maxOrdersPerMonth: 10000,
        maxStorageMb: 500,
        enableTheme: true,
        enableOrdering: true,
        enableInvoicing: true,
        enablePayments: true,
        enableAiTools: true
      },
      {
        id: plan3Id,
        name: 'Ultimate Plan',
        code: 'ultimate',
        description: 'Premium features for large restaurants',
        sortOrder: 2,
        maxTables: 100,
        maxMenuItems: 500,
        maxStaffUsers: 50,
        maxOrdersPerMonth: 100000,
        maxStorageMb: 2000,
        enableTheme: true,
        enableOrdering: true,
        enableInvoicing: true,
        enablePayments: true,
        enableAiTools: true
      },
      {
        id: plan4Id,
        name: 'Trial Plan',
        code: 'trial',
        description: '',
        hidden: true,
        trial: true,
        sortOrder: -1,
        maxTables: 100,
        maxMenuItems: 500,
        maxStaffUsers: 50,
        maxOrdersPerMonth: 100000,
        maxStorageMb: 2000,
        enableTheme: true,
        enableOrdering: true,
        enableInvoicing: true,
        enablePayments: true,
        enableAiTools: true
      }
    ])

    await tx.insert(planPricesTable).values([
      {
        planId: plan1Id,
        currencyCode: 'INR',
        cycle: 'monthly',
        displayAmount: '1799',
        effectiveFrom: today
      },
      {
        planId: plan1Id,
        currencyCode: 'INR',
        cycle: 'annual',
        displayAmount: '17999',
        effectiveFrom: today
      },
      {
        planId: plan1Id,
        currencyCode: 'USD',
        cycle: 'monthly',
        displayAmount: '20.00',
        effectiveFrom: today
      },
      {
        planId: plan1Id,
        currencyCode: 'USD',
        cycle: 'annual',
        displayAmount: '200.00',
        effectiveFrom: today
      },
      {
        planId: plan1Id,
        currencyCode: 'GBP',
        cycle: 'monthly',
        displayAmount: '16.00',
        effectiveFrom: today
      },
      {
        planId: plan1Id,
        currencyCode: 'GBP',
        cycle: 'annual',
        displayAmount: '160.00',
        effectiveFrom: today
      },
      {
        planId: plan2Id,
        currencyCode: 'INR',
        cycle: 'monthly',
        displayAmount: '2999',
        effectiveFrom: today
      },
      {
        planId: plan2Id,
        currencyCode: 'INR',
        cycle: 'annual',
        displayAmount: '29999',
        effectiveFrom: today
      },
      {
        planId: plan2Id,
        currencyCode: 'USD',
        cycle: 'monthly',
        displayAmount: '35.00',
        effectiveFrom: today
      },
      {
        planId: plan2Id,
        currencyCode: 'USD',
        cycle: 'annual',
        displayAmount: '350.00',
        effectiveFrom: today
      },
      {
        planId: plan2Id,
        currencyCode: 'GBP',
        cycle: 'monthly',
        displayAmount: '28.00',
        effectiveFrom: today
      },
      {
        planId: plan2Id,
        currencyCode: 'GBP',
        cycle: 'annual',
        displayAmount: '280.00',
        effectiveFrom: today
      },
      {
        planId: plan3Id,
        currencyCode: 'INR',
        cycle: 'monthly',
        displayAmount: '5999',
        effectiveFrom: today
      },
      {
        planId: plan3Id,
        currencyCode: 'INR',
        cycle: 'annual',
        displayAmount: '59999',
        effectiveFrom: today
      },
      {
        planId: plan3Id,
        currencyCode: 'USD',
        cycle: 'monthly',
        displayAmount: '75.00',
        effectiveFrom: today
      },
      {
        planId: plan3Id,
        currencyCode: 'USD',
        cycle: 'annual',
        displayAmount: '750.00',
        effectiveFrom: today
      },
      {
        planId: plan3Id,
        currencyCode: 'GBP',
        cycle: 'monthly',
        displayAmount: '60.00',
        effectiveFrom: today
      },
      {
        planId: plan3Id,
        currencyCode: 'GBP',
        cycle: 'annual',
        displayAmount: '600.00',
        effectiveFrom: today
      }
    ])

    // -------------------------------------------------------------------------
    // SECTION 2: Restaurants
    // -------------------------------------------------------------------------

    // US, India, and UK restaurants with different currency and tax setups.
    const restaurant1Id = restaurantsTable.id.defaultFn!()
    const restaurant2Id = restaurantsTable.id.defaultFn!()
    const restaurant3Id = restaurantsTable.id.defaultFn!()
    await tx.insert(restaurantsTable).values([
      {
        id: restaurant1Id,
        name: 'Pizza Place',
        slug: 'pizza-place',
        phone: '123-456-7890',
        email: 'pizza@example.com',
        addressLine1: '123 Main St',
        addressLine2: 'Suite 100',
        city: 'Anytown',
        state: 'CA',
        postalCode: '12345',
        country: 'US',
        currencyCode: 'USD',
        timezone: 'America/Los_Angeles',
        taxRounding: 'invoice',
        roundingMode: 'half_up',
        enableOrdering: true,
        enablePayment: false,
        logoUrl:
          seedImage(
            'https://images.unsplash.com/photo-1513104890138-7c749659a591'
          ) ?? null,
        ownerId: user1Id
      },
      {
        id: restaurant2Id,
        name: 'Ice Cream Parlor',
        slug: 'ice-cream-parlor',
        phone: '9876543210',
        email: 'icecream@example.com',
        addressLine1: '456 Elm St',
        addressLine2: '',
        city: 'Udaipur',
        state: 'Rajasthan',
        postalCode: '313001',
        country: 'IN',
        currencyCode: 'INR',
        timezone: 'Asia/Kolkata',
        taxRounding: 'line',
        roundingMode: 'half_up',
        enableOrdering: true,
        enablePayment: false,
        gstin: '27ABCDE1234F1Z5',
        pan: 'ABCDE1234F',
        logoUrl:
          seedImage(
            'https://images.unsplash.com/photo-1501443762994-82bd5dace89a'
          ) ?? null,
        ownerId: user2Id
      },
      {
        id: restaurant3Id,
        name: 'The Green Fork',
        slug: DEMO_TABLE.restaurantSlug,
        phone: '020 7946 0123',
        email: 'greenfork@example.com',
        addressLine1: '12 Camden High Street',
        addressLine2: '',
        city: 'London',
        state: '',
        postalCode: 'NW1 0JH',
        country: 'GB',
        currencyCode: 'GBP',
        timezone: 'Europe/London',
        taxRounding: 'invoice',
        roundingMode: 'half_up',
        enableOrdering: true,
        enablePayment: false,
        taxNumber: 'GB123456789',
        logoUrl:
          seedImage(
            'https://images.unsplash.com/photo-1512621776951-a57141f2eefd'
          ) ?? null,
        ownerId: user3Id
      }
    ])

    // Seed per-restaurant subscriptions
    await tx.insert(subscriptionsTable).values([
      {
        restaurantId: restaurant1Id,
        planId: plan3Id,
        startedAt: today,
        endsAt: oneYearLater
      },
      {
        restaurantId: restaurant2Id,
        planId: plan3Id,
        startedAt: today,
        endsAt: oneYearLater
      },
      {
        restaurantId: restaurant3Id,
        planId: plan3Id,
        startedAt: today,
        endsAt: oneYearLater
      }
    ])

    // Link users to their respective restaurants as owners.
    await tx.insert(restaurantUsersTable).values([
      {
        restaurantId: restaurant1Id,
        userId: user1Id,
        role: 'owner'
      },
      {
        restaurantId: restaurant2Id,
        userId: user2Id,
        role: 'owner'
      },
      {
        restaurantId: restaurant1Id,
        userId: superadmin1Id,
        role: 'admin'
      },
      {
        restaurantId: restaurant1Id,
        userId: superadmin2Id,
        role: 'admin'
      },
      {
        restaurantId: restaurant2Id,
        userId: superadmin1Id,
        role: 'admin'
      },
      {
        restaurantId: restaurant2Id,
        userId: superadmin2Id,
        role: 'admin'
      },
      { restaurantId: restaurant3Id, userId: user3Id, role: 'owner' },
      { restaurantId: restaurant3Id, userId: superadmin1Id, role: 'admin' },
      { restaurantId: restaurant3Id, userId: superadmin2Id, role: 'admin' }
    ])

    // -------------------------------------------------------------------------
    // SECTION 3: Restaurant Tables
    // -------------------------------------------------------------------------

    // Seed a dining room per restaurant. Six tables give the sample data
    // generator room to spread sittings and still leave tables free for the
    // live sessions it opens on today's date. The Green Fork's first table
    // keeps the public demo code that the homepage menu link opens.
    const tableCapacities = [4, 2, 6, 4, 2, 8]
    await tx.insert(restaurantTablesTable).values(
      [restaurant1Id, restaurant2Id, restaurant3Id].flatMap(restaurantId =>
        tableCapacities.map((capacity, index) => ({
          restaurantId,
          name: `Table ${index + 1}`,
          capacity,
          ...(restaurantId === restaurant3Id && index === 0
            ? { code: DEMO_TABLE.code }
            : {})
        }))
      )
    )

    // -------------------------------------------------------------------------
    // SECTION 4: Tax Configuration
    // -------------------------------------------------------------------------

    // Create one tax class per restaurant based on region/business rules.
    const salesTaxId = taxClassesTable.id.defaultFn!()
    const GST5Id = taxClassesTable.id.defaultFn!()
    const VAT20Id = taxClassesTable.id.defaultFn!()
    await tx.insert(taxClassesTable).values([
      {
        id: salesTaxId,
        name: 'Sales Tax',
        isDefault: true,
        includedInPrice: false,
        restaurantId: restaurant1Id
      },
      {
        id: GST5Id,
        name: 'GST 5%',
        isDefault: true,
        includedInPrice: true,
        restaurantId: restaurant2Id
      },
      {
        id: VAT20Id,
        name: 'VAT 20%',
        isDefault: true,
        includedInPrice: true,
        restaurantId: restaurant3Id
      }
    ])

    /**
     * Seed tax rates for each tax class:
     * - US restaurant: single Sales Tax rate
     * - Indian restaurant: CGST + SGST (intrastate), IGST (interstate)
     * - UK restaurant: VAT 20% included in prices
     */
    await tx.insert(taxRatesTable).values([
      {
        taxClassId: salesTaxId,
        name: 'CA Sales Tax',
        rate: '8.25',
        priority: 0
      },
      {
        taxClassId: GST5Id,
        name: 'CGST',
        rate: '2.5', // Half of 5%
        priority: 0
      },
      {
        taxClassId: GST5Id,
        name: 'SGST',
        rate: '2.5', // Half of 5%
        priority: 1
      },
      {
        taxClassId: VAT20Id,
        name: 'VAT',
        rate: '20',
        priority: 0
      }
    ])

    /**
     * Seed one charge where a restaurant would add one to every order:
     * - US restaurant: a flat packaging fee, untaxed
     * - UK restaurant: a 12.5% service charge on the VAT-inclusive bill
     * The Indian restaurant has none, so the sample data also shows a
     * restaurant without charges.
     */
    await tx.insert(restaurantChargesTable).values([
      {
        restaurantId: restaurant1Id,
        name: 'Packaging fee',
        type: 'flat',
        value: '1.50',
        autoApplyQr: true,
        autoApplyStaff: true
      },
      {
        restaurantId: restaurant3Id,
        name: 'Service charge',
        type: 'percentage',
        value: '12.5',
        apply: 'after_tax',
        taxClassId: VAT20Id,
        autoApplyQr: true,
        autoApplyStaff: true
      }
    ])

    // -------------------------------------------------------------------------
    // SECTION 5: Menu Categories
    // -------------------------------------------------------------------------

    // Create menu groups for each restaurant.
    const menuCategory1Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory2Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory3Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory4Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory5Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory6Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory7Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory8Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory9Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory10Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory11Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory12Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory13Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory14Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory15Id = menuCategoriesTable.id.defaultFn!()
    const menuCategory16Id = menuCategoriesTable.id.defaultFn!()
    await tx.insert(menuCategoriesTable).values([
      // Restaurant 1 categories
      {
        id: menuCategory1Id,
        name: 'Appetizers',
        restaurantId: restaurant1Id,
        sortOrder: 0,
        imageUrl:
          seedImage(
            'https://images.unsplash.com/photo-1541529086526-db283c563270'
          ) ?? null
      },
      {
        id: menuCategory2Id,
        name: 'Main Courses',
        restaurantId: restaurant1Id,
        sortOrder: 1,
        imageUrl:
          seedImage(
            'https://images.unsplash.com/photo-1574071318508-1cdbab80d002'
          ) ?? null
      },
      {
        id: menuCategory3Id,
        name: 'Salads',
        restaurantId: restaurant1Id,
        sortOrder: 2,
        imageUrl:
          seedImage(
            'https://images.unsplash.com/photo-1546793665-c74683f339c1'
          ) ?? null
      },
      {
        id: menuCategory4Id,
        name: 'Pasta',
        restaurantId: restaurant1Id,
        sortOrder: 3,
        imageUrl:
          seedImage(
            'https://images.unsplash.com/photo-1563379926898-05f4575a45d8'
          ) ?? null
      },
      {
        id: menuCategory5Id,
        name: 'Desserts',
        restaurantId: restaurant1Id,
        sortOrder: 4,
        imageUrl:
          seedImage(
            'https://images.unsplash.com/photo-1551024601-bec78aea704b'
          ) ?? null
      },
      {
        id: menuCategory6Id,
        name: 'Sides',
        restaurantId: restaurant1Id,
        sortOrder: 5,
        imageUrl:
          seedImage(
            'https://images.unsplash.com/photo-1576107232684-1279f390859f'
          ) ?? null
      },
      {
        id: menuCategory7Id,
        name: 'Drinks',
        restaurantId: restaurant1Id,
        sortOrder: 6,
        imageUrl:
          seedImage(
            'https://images.unsplash.com/photo-1544145945-f90425340c7e'
          ) ?? null
      },
      // Restaurant 2 categories
      {
        id: menuCategory8Id,
        name: 'Desserts',
        restaurantId: restaurant2Id,
        sortOrder: 0,
        imageUrl:
          seedImage(
            'https://images.unsplash.com/photo-1497034825429-c343d7c6a68f'
          ) ?? null
      },
      {
        id: menuCategory9Id,
        name: 'Beverages',
        restaurantId: restaurant2Id,
        sortOrder: 1,
        imageUrl:
          seedImage(
            'https://images.unsplash.com/photo-1523677011781-c91d1bbe2f9e'
          ) ?? null
      },
      {
        id: menuCategory10Id,
        name: 'Sundaes',
        restaurantId: restaurant2Id,
        sortOrder: 2,
        imageUrl:
          seedImage(
            'https://images.unsplash.com/photo-1514849302-984523450cf4'
          ) ?? null
      },
      {
        id: menuCategory11Id,
        name: 'Shakes',
        restaurantId: restaurant2Id,
        sortOrder: 3,
        imageUrl:
          seedImage(
            'https://images.unsplash.com/photo-1553787499-6f9133860278'
          ) ?? null
      },
      {
        id: menuCategory12Id,
        name: 'Snacks',
        restaurantId: restaurant2Id,
        sortOrder: 4,
        imageUrl:
          seedImage(
            'https://images.unsplash.com/photo-1606491956689-2ea866880c84'
          ) ?? null
      },
      {
        id: menuCategory13Id,
        name: 'Waffles',
        restaurantId: restaurant2Id,
        sortOrder: 5,
        imageUrl:
          seedImage(
            'https://images.unsplash.com/photo-1504754524776-8f4f37790ca0'
          ) ?? null
      },
      // Restaurant 3 categories
      {
        id: menuCategory14Id,
        name: 'Starters',
        restaurantId: restaurant3Id,
        sortOrder: 0,
        imageUrl:
          seedImage(
            'https://images.unsplash.com/photo-1476718406336-bb5a9690ee2a'
          ) ?? null
      },
      {
        id: menuCategory15Id,
        name: 'Mains',
        restaurantId: restaurant3Id,
        sortOrder: 1,
        imageUrl:
          seedImage(
            'https://images.unsplash.com/photo-1493770348161-369560ae357d'
          ) ?? null
      },
      {
        id: menuCategory16Id,
        name: 'Puddings',
        restaurantId: restaurant3Id,
        sortOrder: 2,
        imageUrl:
          seedImage(
            'https://images.unsplash.com/photo-1488477181946-6428a0291777'
          ) ?? null
      }
    ])

    // -------------------------------------------------------------------------
    // SECTION 6: Menu Items
    // -------------------------------------------------------------------------

    // Generate IDs for menu items to reference from images and add-on groups.
    const menuItem1Id = menuItemsTable.id.defaultFn!()
    const menuItem2Id = menuItemsTable.id.defaultFn!()
    const menuItem3Id = menuItemsTable.id.defaultFn!()
    const menuItem4Id = menuItemsTable.id.defaultFn!()
    const menuItem5Id = menuItemsTable.id.defaultFn!()
    const menuItem6Id = menuItemsTable.id.defaultFn!()
    const menuItem7Id = menuItemsTable.id.defaultFn!()
    const menuItem8Id = menuItemsTable.id.defaultFn!()
    const menuItem9Id = menuItemsTable.id.defaultFn!()
    const menuItem10Id = menuItemsTable.id.defaultFn!()
    const menuItem11Id = menuItemsTable.id.defaultFn!()
    const menuItem12Id = menuItemsTable.id.defaultFn!()
    const menuItem13Id = menuItemsTable.id.defaultFn!()
    const menuItem14Id = menuItemsTable.id.defaultFn!()
    const menuItem15Id = menuItemsTable.id.defaultFn!()
    const menuItem16Id = menuItemsTable.id.defaultFn!()
    const menuItem17Id = menuItemsTable.id.defaultFn!()
    const menuItem18Id = menuItemsTable.id.defaultFn!()
    const menuItem19Id = menuItemsTable.id.defaultFn!()
    const menuItem20Id = menuItemsTable.id.defaultFn!()
    const menuItem21Id = menuItemsTable.id.defaultFn!()
    const menuItem22Id = menuItemsTable.id.defaultFn!()
    const menuItem23Id = menuItemsTable.id.defaultFn!()
    const menuItem24Id = menuItemsTable.id.defaultFn!()
    const menuItem25Id = menuItemsTable.id.defaultFn!()
    const menuItem26Id = menuItemsTable.id.defaultFn!()
    const menuItem27Id = menuItemsTable.id.defaultFn!()
    const menuItem28Id = menuItemsTable.id.defaultFn!()
    const menuItem29Id = menuItemsTable.id.defaultFn!()
    const menuItem30Id = menuItemsTable.id.defaultFn!()
    const menuItem31Id = menuItemsTable.id.defaultFn!()
    const menuItem32Id = menuItemsTable.id.defaultFn!()
    const menuItem33Id = menuItemsTable.id.defaultFn!()
    const menuItem34Id = menuItemsTable.id.defaultFn!()
    const menuItem35Id = menuItemsTable.id.defaultFn!()

    // Seed representative menu items across categories.
    await tx.insert(menuItemsTable).values([
      // Restaurant 1 menu items
      {
        id: menuItem1Id,
        restaurantId: restaurant1Id,
        name: 'Garlic Bread',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory1Id,
        description: 'Toasted bread with garlic and herbs',
        price: '4.99',
        compareAtPrice: '5.99',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem2Id,
        restaurantId: restaurant1Id,
        name: 'Bruschetta',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory1Id,
        description: 'Grilled bread with tomatoes, basil, and olive oil',
        price: '6.49',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem3Id,
        restaurantId: restaurant1Id,
        name: 'Mozzarella Sticks',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory1Id,
        description: 'Crispy fried mozzarella served with marinara',
        price: '7.99',
        sortOrder: 2,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem4Id,
        restaurantId: restaurant1Id,
        name: 'Margherita Pizza',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory2Id,
        description: 'Classic pizza with tomato sauce, mozzarella, and basil',
        price: '12.99',
        compareAtPrice: '14.99',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem5Id,
        restaurantId: restaurant1Id,
        name: 'Spinach and Ricotta Pizza',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory2Id,
        description: 'Creamy spinach and ricotta on a tomato base',
        price: '14.99',
        compareAtPrice: '16.99',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem6Id,
        restaurantId: restaurant1Id,
        name: 'Veggie Supreme Pizza',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory2Id,
        description: 'Peppers, olives, onions, and mozzarella',
        price: '16.49',
        sortOrder: 2,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem7Id,
        restaurantId: restaurant1Id,
        name: 'Caesar Salad',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory3Id,
        description: 'Romaine, croutons, parmesan, and Caesar dressing',
        price: '9.49',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem8Id,
        restaurantId: restaurant1Id,
        name: 'Greek Salad',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory3Id,
        description: 'Cucumber, tomato, olives, feta, and oregano',
        price: '9.99',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem9Id,
        restaurantId: restaurant1Id,
        name: 'Penne Alfredo',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory4Id,
        description: 'Creamy Alfredo sauce with penne pasta',
        price: '13.49',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem10Id,
        restaurantId: restaurant1Id,
        name: 'Spaghetti Arrabbiata',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory4Id,
        description: 'Spicy tomato sauce with spaghetti',
        price: '12.99',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem11Id,
        restaurantId: restaurant1Id,
        name: 'Tiramisu',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory5Id,
        description: 'Coffee-soaked ladyfingers with mascarpone cream',
        price: '7.49',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem12Id,
        restaurantId: restaurant1Id,
        name: 'Chocolate Lava Cake',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory5Id,
        description: 'Warm chocolate cake with a molten center',
        price: '7.99',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem13Id,
        restaurantId: restaurant1Id,
        name: 'French Fries',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory6Id,
        description: 'Crispy golden fries with house seasoning',
        price: '3.99',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem14Id,
        restaurantId: restaurant1Id,
        name: 'Onion Rings',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory6Id,
        description: 'Battered onion rings served with dipping sauce',
        price: '4.49',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem15Id,
        restaurantId: restaurant1Id,
        name: 'Cola',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory7Id,
        description: 'Chilled cola served with ice',
        price: '2.49',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      {
        id: menuItem16Id,
        restaurantId: restaurant1Id,
        name: 'Lemonade',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory7Id,
        description: 'Fresh lemonade with a hint of mint',
        price: '2.99',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: salesTaxId
      },
      // Restaurant 2 menu items
      {
        id: menuItem17Id,
        restaurantId: restaurant2Id,
        name: 'Chocolate Ice Cream',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory8Id,
        description: 'Rich and creamy chocolate ice cream',
        price: '30',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem18Id,
        restaurantId: restaurant2Id,
        name: 'Vanilla Ice Cream',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory8Id,
        description: 'Classic vanilla ice cream made with real vanilla beans',
        price: '25',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem19Id,
        restaurantId: restaurant2Id,
        name: 'Mango Lassi',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory9Id,
        description: 'Refreshing mango yogurt drink with a hint of cardamom',
        price: '35',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem20Id,
        restaurantId: restaurant2Id,
        name: 'Cold Coffee',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory9Id,
        description: 'Chilled coffee blended with milk and ice',
        price: '60',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem21Id,
        restaurantId: restaurant2Id,
        name: 'Brownie Sundae',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory10Id,
        description:
          'Vanilla ice cream with brownie, chocolate sauce, and nuts',
        price: '120',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem22Id,
        restaurantId: restaurant2Id,
        name: 'Fruit Sundae',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory10Id,
        description: 'Assorted fruits with ice cream and honey',
        price: '110',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem23Id,
        restaurantId: restaurant2Id,
        name: 'Strawberry Milkshake',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory11Id,
        description: 'Strawberry shake topped with whipped cream',
        price: '90',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem24Id,
        restaurantId: restaurant2Id,
        name: 'Chocolate Milkshake',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory11Id,
        description: 'Chocolate shake blended with ice cream',
        price: '95',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem25Id,
        restaurantId: restaurant2Id,
        name: 'Samosa',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory12Id,
        description: 'Crispy pastry stuffed with spiced potatoes',
        price: '25',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem26Id,
        restaurantId: restaurant2Id,
        name: 'Chocolate Waffle',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory13Id,
        description: 'Warm waffle topped with chocolate sauce',
        price: '140',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: GST5Id
      },
      {
        id: menuItem27Id,
        restaurantId: restaurant2Id,
        name: 'Strawberry Waffle',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory13Id,
        description: 'Warm waffle topped with strawberry sauce',
        price: '145',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: GST5Id
      },
      // Restaurant 3 menu items, every one vegetarian or vegan
      {
        id: menuItem28Id,
        restaurantId: restaurant3Id,
        name: 'Soup of the Day',
        status: 'active',
        type: 'vegan',
        categoryId: menuCategory14Id,
        description: 'Seasonal vegetable soup with crusty sourdough',
        price: '6.50',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: VAT20Id
      },
      {
        id: menuItem29Id,
        restaurantId: restaurant3Id,
        name: 'Halloumi Fries',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory14Id,
        description: 'Crispy halloumi with pomegranate and mint yoghurt',
        price: '7.95',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: VAT20Id
      },
      {
        id: menuItem30Id,
        restaurantId: restaurant3Id,
        name: 'Welsh Rarebit',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory14Id,
        description: 'Toasted bread under a mustard and cheddar sauce',
        price: '7.25',
        sortOrder: 2,
        isTaxable: true,
        taxClassId: VAT20Id
      },
      {
        id: menuItem31Id,
        restaurantId: restaurant3Id,
        name: 'Cheese and Onion Pie',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory15Id,
        description:
          'Shortcrust pie with mature cheddar and onion, mash, and gravy',
        price: '14.50',
        compareAtPrice: '16.00',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: VAT20Id
      },
      {
        id: menuItem32Id,
        restaurantId: restaurant3Id,
        name: 'Nut Roast',
        status: 'active',
        type: 'vegan',
        categoryId: menuCategory15Id,
        description: 'Roast vegetables, roast potatoes, and onion gravy',
        price: '15.95',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: VAT20Id
      },
      {
        id: menuItem33Id,
        restaurantId: restaurant3Id,
        name: 'Cauliflower Cheese Bake',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory15Id,
        description: 'Baked cauliflower in mature cheddar sauce with greens',
        price: '13.75',
        sortOrder: 2,
        isTaxable: true,
        taxClassId: VAT20Id
      },
      {
        id: menuItem34Id,
        restaurantId: restaurant3Id,
        name: 'Sticky Toffee Pudding',
        status: 'active',
        type: 'veg',
        categoryId: menuCategory16Id,
        description: 'Date sponge with toffee sauce and vanilla ice cream',
        price: '7.50',
        sortOrder: 0,
        isTaxable: true,
        taxClassId: VAT20Id
      },
      {
        id: menuItem35Id,
        restaurantId: restaurant3Id,
        name: 'Apple Crumble',
        status: 'active',
        type: 'vegan',
        categoryId: menuCategory16Id,
        description: 'Bramley apple crumble with oat topping and custard',
        price: '6.95',
        sortOrder: 1,
        isTaxable: true,
        taxClassId: VAT20Id
      }
    ])

    // -------------------------------------------------------------------------
    // SECTION 7: Menu Item Images
    // -------------------------------------------------------------------------

    // Attach one display image per menu item. Skip rows whose download failed.
    const menuItemImages = [
      {
        menuItemId: menuItem1Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1619535860434-ba1d8fa12536',
        altText: 'Garlic Bread'
      },
      {
        menuItemId: menuItem2Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1572695157366-5e585ab2b69f',
        altText: 'Bruschetta'
      },
      {
        menuItemId: menuItem3Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1531749668029-2db88e4276c7',
        altText: 'Mozzarella Sticks'
      },
      {
        menuItemId: menuItem4Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1598023696416-0193a0bcd302',
        altText: 'Margherita Pizza'
      },
      {
        menuItemId: menuItem5Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1692737580547-b45bb4a02356',
        altText: 'Spinach and Ricotta Pizza'
      },
      {
        menuItemId: menuItem6Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38',
        altText: 'Veggie Supreme Pizza'
      },
      {
        menuItemId: menuItem7Id,
        sourceUrl: 'https://images.unsplash.com/photo-1550304943-4f24f54ddde9',
        altText: 'Caesar Salad'
      },
      {
        menuItemId: menuItem8Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1540420773420-3366772f4999',
        altText: 'Greek Salad'
      },
      {
        menuItemId: menuItem9Id,
        sourceUrl: 'https://images.unsplash.com/photo-1555949258-eb67b1ef0ceb',
        altText: 'Penne Alfredo'
      },
      {
        menuItemId: menuItem10Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1626844131082-256783844137',
        altText: 'Spaghetti Arrabbiata'
      },
      {
        menuItemId: menuItem11Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9',
        altText: 'Tiramisu'
      },
      {
        menuItemId: menuItem12Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1617305855058-336d24456869',
        altText: 'Chocolate Lava Cake'
      },
      {
        menuItemId: menuItem13Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1573080496219-bb080dd4f877',
        altText: 'French Fries'
      },
      {
        menuItemId: menuItem14Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1639024471283-03518883512d',
        altText: 'Onion Rings'
      },
      {
        menuItemId: menuItem15Id,
        sourceUrl: 'https://images.unsplash.com/photo-1554866585-cd94860890b7',
        altText: 'Cola'
      },
      {
        menuItemId: menuItem16Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1621263764928-df1444c5e859',
        altText: 'Lemonade'
      },
      {
        menuItemId: menuItem17Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1580915411954-282cb1b0d780',
        altText: 'Chocolate Ice Cream'
      },
      {
        menuItemId: menuItem18Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1570197788417-0e82375c9371',
        altText: 'Vanilla Ice Cream'
      },
      {
        menuItemId: menuItem19Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1623065422902-30a2d299bbe4',
        altText: 'Mango Lassi'
      },
      {
        menuItemId: menuItem20Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5',
        altText: 'Cold Coffee'
      },
      {
        menuItemId: menuItem21Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1624353365286-3f8d62daad51',
        altText: 'Brownie Sundae'
      },
      {
        menuItemId: menuItem22Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1629385701021-fcd568a743e8',
        altText: 'Fruit Sundae'
      },
      {
        menuItemId: menuItem23Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1579954115545-a95591f28bfc',
        altText: 'Strawberry Milkshake'
      },
      {
        menuItemId: menuItem24Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1572490122747-3968b75cc699',
        altText: 'Chocolate Milkshake'
      },
      {
        menuItemId: menuItem25Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1601050690597-df0568f70950',
        altText: 'Samosa'
      },
      {
        menuItemId: menuItem26Id,
        sourceUrl: 'https://images.unsplash.com/photo-1562376552-0d160a2f238d',
        altText: 'Chocolate Waffle'
      },
      {
        menuItemId: menuItem27Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1568051243851-f9b136146e97',
        altText: 'Strawberry Waffle'
      },
      {
        menuItemId: menuItem28Id,
        sourceUrl: 'https://images.unsplash.com/photo-1547592166-23ac45744acd',
        altText: 'Soup of the Day'
      },
      {
        menuItemId: menuItem29Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1518013431117-eb1465fa5752',
        altText: 'Halloumi Fries'
      },
      {
        menuItemId: menuItem30Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1528735602780-2552fd46c7af',
        altText: 'Welsh Rarebit'
      },
      {
        menuItemId: menuItem31Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1587248720327-8eb72564be1e',
        altText: 'Cheese and Onion Pie'
      },
      {
        menuItemId: menuItem32Id,
        sourceUrl: 'https://images.unsplash.com/photo-1547496502-affa22d38842',
        altText: 'Nut Roast'
      },
      {
        menuItemId: menuItem33Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1510629954389-c1e0da47d414',
        altText: 'Cauliflower Cheese Bake'
      },
      {
        menuItemId: menuItem34Id,
        sourceUrl: 'https://images.unsplash.com/photo-1551024506-0bccd828d307',
        altText: 'Sticky Toffee Pudding'
      },
      {
        menuItemId: menuItem35Id,
        sourceUrl:
          'https://images.unsplash.com/photo-1621743478914-cc8a86d7e7b5',
        altText: 'Apple Crumble'
      }
    ]
      .map(row => {
        const url = seedImage(row.sourceUrl)
        return url
          ? { menuItemId: row.menuItemId, url, altText: row.altText }
          : null
      })
      .filter(
        (row): row is { menuItemId: string; url: string; altText: string } =>
          row !== null
      )

    if (menuItemImages.length > 0) {
      await tx.insert(menuItemImagesTable).values(menuItemImages)
    }

    // -------------------------------------------------------------------------
    // SECTION 8: Add-on Groups and Add-ons
    // -------------------------------------------------------------------------

    // Create configuration groups used to customize selected items.
    const addOnGroup1Id = menuItemAddOnGroupsTable.id.defaultFn!()
    const addOnGroup2Id = menuItemAddOnGroupsTable.id.defaultFn!()
    const addOnGroup3Id = menuItemAddOnGroupsTable.id.defaultFn!()
    const addOnGroup4Id = menuItemAddOnGroupsTable.id.defaultFn!()
    await tx.insert(menuItemAddOnGroupsTable).values([
      {
        id: addOnGroup1Id,
        menuItemId: menuItem4Id,
        name: 'Extra Toppings'
      },
      {
        id: addOnGroup2Id,
        menuItemId: menuItem19Id,
        name: 'Size Options',
        isRequired: true,
        minSelections: 1,
        maxSelections: 1
      },
      {
        id: addOnGroup3Id,
        menuItemId: menuItem31Id,
        name: 'Sides'
      },
      {
        id: addOnGroup4Id,
        menuItemId: menuItem34Id,
        name: 'Served With',
        isRequired: true,
        minSelections: 1,
        maxSelections: 1
      }
    ])

    // Seed choices for each add-on group with display order and price delta.
    await tx.insert(menuItemAddOnsTable).values([
      {
        groupId: addOnGroup1Id,
        name: 'Olives',
        price: '1.5',
        sortOrder: 0
      },
      {
        groupId: addOnGroup1Id,
        name: 'Sweetcorn',
        price: '1.5',
        sortOrder: 1
      },
      {
        groupId: addOnGroup1Id,
        name: 'Extra Cheese',
        price: '2',
        sortOrder: 2
      },
      {
        groupId: addOnGroup2Id,
        name: 'Regular',
        price: '0',
        sortOrder: 0
      },
      {
        groupId: addOnGroup2Id,
        name: 'Large',
        price: '10',
        sortOrder: 1
      },
      {
        groupId: addOnGroup3Id,
        name: 'Mushy Peas',
        price: '2.50',
        sortOrder: 0
      },
      {
        groupId: addOnGroup3Id,
        name: 'Chips',
        price: '3.00',
        sortOrder: 1
      },
      {
        groupId: addOnGroup3Id,
        name: 'Extra Gravy',
        price: '1.00',
        sortOrder: 2
      },
      {
        groupId: addOnGroup4Id,
        name: 'Vanilla Ice Cream',
        price: '0',
        sortOrder: 0
      },
      {
        groupId: addOnGroup4Id,
        name: 'Custard',
        price: '0',
        sortOrder: 1
      },
      {
        groupId: addOnGroup4Id,
        name: 'Clotted Cream',
        price: '1.50',
        sortOrder: 2
      }
    ])

    // -------------------------------------------------------------------------
    // SECTION 10: Sample Trading Data
    // -------------------------------------------------------------------------

    // the configured days of orders, invoices, payments, refunds, reviews, and live table
    // sessions per restaurant, so a seeded database shows a working dashboard
    // and populated reports on first login. Off unless asked for: a seed is the
    // starting point for real data, and sample rows would mix into it.
    if (demoData) {
      for (const [restaurantId, ownerId] of [
        [restaurant1Id, user1Id],
        [restaurant2Id, user2Id],
        [restaurant3Id, user3Id]
      ] as [string, string][]) {
        await generateDemoData(tx, { restaurantId, actorUserId: ownerId })
      }
    }

    // Marker last so a failed seed never blocks a retry.
    await tx.insert(seedRunsTable).values({ id: SEED_RUN_MARKER_ID })
  })

  return { skipped: false }
}

// Execute the seeding function and exit the process on completion.
// Pass --demo to add the configured days of sample trading data (`bun run db:seed:demo`).
if (import.meta.main) {
  seedDatabase(db, { demoData: process.argv.includes('--demo') })
    .then(result => {
      if (result.skipped) {
        console.info('Database already seeded; skipping.')
      }
      process.exit()
    })
    .catch(err => {
      console.error('Error running seed:', err)
      process.exit(1)
    })
}
