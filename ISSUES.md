# Other

H-17. Deleting a user from the admin panel always fails src/app/(admin)/admin/settings/users/page.tsx:141-166; src/db/schema.ts:219, :1344. restaurants.ownerId and file_uploads.uploadedBy are both onDelete: 'restrict', and nothing unlinks them first. Every user who matters is undeletable, and the failure surfaces as a masked generic error. Deletion requests cannot be honoured through the product.

H-20. Both dashboards render a full page of zeros when the query fails restaurant-dashboard.tsx:50-58, admin-dashboard.tsx:34-39. Neither reads isError. Every consumer falls back to a zero literal, so a failed load renders Revenue ₹0.00, Orders 0 with empty axes and no indication of failure, indistinguishable from a dead trading day. Systemic: of 39 useSafeActionQuery call sites, exactly one reads the error.

H-22. No staleTime anywhere, so every window focus re-runs the full dashboard aggregation src/components/react-query-provider.tsx:40. With staleTime: 0 and refetchOnWindowFocus on, a manager alt-tabbing back re-runs roughly 20 aggregate queries, several of them GROUP BY scans over sales_order_items. Only 3 of 39 call sites override it.

H-23. Invoice customer prefill overwrites typed input on background refetch create-invoice-dialog.tsx:96-106. The effect depends on orders, a query result whose identity changes on every refetch, guarded only by if (!order || customerName) return. Clear the name to retype it, alt-tab, and phone, email, tax number, and notes are all silently reset to the order's stored values. These fields go onto a legal invoice. The correct ref-latch pattern already exists at live-session-client.tsx:123-141.

H-24. Menu items with no category are silently invisible to guests src/app/(menu)/m/[restaurant]/[table]/page.tsx:47. Items with a null categoryId are dropped from the public menu. categoryId is optional in the schema, and menu_items.category_id is onDelete: 'set null', so deleting a category behind a plain confirm() removes every one of its dishes from every QR menu instantly. The dashboard still lists them as Active and Available under "No category", so nothing looks wrong until a guest complains.

H-25. Trial expiry takes the whole restaurant offline, including the public QR menu src/lib/plan-assignments.ts:44-54; src/app/(menu)/m/[restaurant]/[table]/page.tsx:30-31. grantTrial writes endsAt = +14 days. Nothing renews it, warns before it, or runs on expiry. At the 14-day mark, mid-service, every QR code starts returning a 404 and staff lose ordering, invoicing, and payments. Failing closed on writes is right; applying it to the public menu makes an expired trial look like a broken restaurant.

M-16 Cart actions return null on failure instead of throwing, so onError never fires. A guest who misses a required add-on watches the optimistic update appear and then silently vanish 350 ms later, with the computed reason string discarded. Contradicts the documented error convention. (menu)/actions/cart.ts:95-169

M-18 Read-then-write uniqueness checks turn concurrent writes into masked 500s. Confirmed by probe: a second table named "Patio 9" and a second category named "Starters" both return "Something went wrong". upsertTableAction performs no duplicate check at all, so this is deterministic rather than a race. (app)/actions/tables.ts:70, categories.ts:104

M-19 Address validation permits more characters than the columns hold. city/state are varchar(100) but validated at 255 or unbounded, producing a raw Postgres error on a paste accident, then recurring at invoice time. restaurants.validation.ts:26-28
Fix at all the places and create a common zod schema for address in lib/validations.ts

M-20 Unbounded text and integer fields reach the database. Descriptions, image URLs, GSTIN, PAN, and AI-import names have no ceiling; capacity and sortOrder have no maximum. Confirmed by probe: a 200,000-character description was stored, and capacity: 9_999_999_999 returned a masked int4 overflow. menu.validation.ts:16, others

M-21 Table slugs are unvalidated. Confirmed by probe: name 🍕🍕 stored slug: "" (a dead QR code), and an explicit slug of ../../admin?x=1 y was stored verbatim, then interpolated unencoded into the QR URL. A restaurant admin can print codes that send scanning guests anywhere on the trusted origin. tables.validation.ts:12

M-22 updateOrderItemsAction recomputes totals from a snapshot read outside the transaction with no row lock. Two staff editing one order produce header totals reflecting one writer's quantities and the other's arithmetic. updateOrderStatusAction does this correctly with a compare-and-set. (app)/actions/orders.ts:351-480

M-25 Deleting a restaurant needs one click, with no typed confirmation, while the far less destructive ownership transfer requires typing TRANSFER. restaurant-settings-form.tsx:600

M-28 Changing the restaurant slug silently kills every printed QR code. A plain text field with no warning, no confirmation, and no alias for the old slug. (app)/actions/restaurants.ts:406

M-33 plan_prices.effectiveFrom is never read, and there is no unique constraint on (planId, currency, cycle). The moment a second price row is staged, the public pricing page shows an arbitrary one. src/lib/public-pricing.ts:11-21

M-34 Pricing cards render the -1 unlimited sentinel as "not included", showing a grey X and strikethrough for the most generous plan. The comparison table directly below handles it correctly, so one page contradicts itself. (marketing)/pricing.tsx:175-213

# Rate Limiting

H-2. No rate limiting exists anywhere in the application A repository-wide search for rate limiting returns nothing, and there is no src/middleware.ts. Better Auth falls back to in-memory storage (src/lib/auth.ts has no rateLimit block), so on any multi-instance or serverless deployment the effective limit is 5 × instance_count per minute and resets on cold start. Unprotected surfaces include: the public order and cart endpoints, the unauthenticated contact form, magic-link sending, invitation sending and resending, restaurant creation, and the AI endpoints. Fix: Add Redis-backed secondaryStorage for Better Auth and an IP-keyed limiter in front of every (menu) write action, the contact form, and the AI actions.

H-4. Unauthenticated contact form has no rate limiting or bot defense src/app/(marketing)/contact-us/actions.ts:8-22. No captcha, honeypot, IP throttle, or dedupe. A script fills contact_leads without bound, and the admin list runs an unindexed ILIKE '%…%' over message, so a large table also makes the admin panel slow.

H-7. Unbounded restaurant creation and unlimited AI spend per account src/app/(app)/actions/restaurants.ts:42, src/app/(app)/actions/menu.ts:267. No cap on restaurants per user, and each creation grants a fresh trial. getItemsFromImages is a raw server action gated only by getAuthSession(): any signed-in account can post 10 images of 5 MB each to Gemini, unlimited times, with no restaurant scope and no plan check. Because the trial out-features the cheapest paid plan and deleteRestaurantAction erases the subscription history, the trial is farmable indefinitely.

# Storage

C-3. Presigned PUT does not pin Content-Type, allowing stored XSS on the storage domain
File: src/lib/storage.ts:170-180

getSignedUrl is called without signableHeaders. The AWS presigner explicitly places content-type in unsignableHeaders, so the ContentType passed to PutObjectCommand is advisory. Verified by generating a URL with this exact code shape: the result is X-Amz-SignedHeaders=content-length;host. Size is enforced; type is not.

Exploit: Any restaurant member (including staff, who cannot attach an image anywhere in the product) calls generateUploadUrlAction with mimeType: 'image/png', receives a .png key, then performs the PUT with Content-Type: text/html and an HTML body. R2 serves it as HTML. If R2_PUBLIC_URL is a subdomain of the app domain, that is stored XSS on a trusted origin. The existing test asserting that the extension derives from the MIME type gives false confidence: the extension is not what the browser dispatches on.

Fix: Pass signableHeaders: new Set(['content-type']). Confirmed to produce X-Amz-SignedHeaders=content-length;content-type;host. Add X-Content-Type-Options: nosniff at the bucket edge, and a test asserting content-type appears in the signed headers.

H-6. Presigned URL carries an empty-body CRC32 checksum src/lib/storage.ts:61-68. The generated URL includes x-amz-checksum-crc32=AAAAAA%3D%3D, the CRC32 of zero bytes, because the SDK computed it at presign time with no body. On any backend honouring the header, every non-empty PUT fails with BadDigest: uploads broken in production while working in the base64 dev fallback. Fix: Construct the client with requestChecksumCalculation: 'WHEN_REQUIRED'.

H-19. A security regression test is flaky, and the test suite writes to production storage tests/helpers/fixtures.ts:53-64. Independently diagnosed. cleanupFileUploads has inverted logic: it deletes the file_uploads row only when the R2 delete throws. On success the row survives, and the restrict FK then blocks the fixture's restaurant delete, so cleanup() fails and restaurantIds is never cleared, cascading into later tests. Because .env carries all five R2 variables and tests/setup/preload.ts does not mock ~/lib/storage, isR2Configured() is true during bun test: the suite issues real DELETE calls against the production bucket. bunfig.toml retry = 1 usually masks the failure. Observed once in six runs, on the test named cannot set logo to another restaurant's uploaded image key. Fix: Delete the row unconditionally, mock storage in the preload, and unset R2 variables for the test environment.

M-10 Base64 dev fallback returns success before assertMember, so with R2 unconfigured any authenticated user gets a positive response for a restaurant they do not belong to. Dev and prod diverge in authorization behaviour. src/app/actions/uploads.ts:14-18

M-11 No upload quota. Any member including staff can mint unlimited presigned URLs with no plan check, storage cap, or rate limit. Combined with H-15, storage grows without bound. src/app/actions/uploads.ts:8-31

# Date

C-2. Custom dashboard date range is shifted one day earlier for every viewer outside UTC
Files: src/components/dashboard/use-dashboard-range.ts:43, :81, :84, :110

The custom range round-trips through nuqs parseAsIsoDate, which parses YYYY-MM-DD as UTC midnight. calendarDateInTimeZone (src/lib/timezone.ts:167-169) then reads that Date with local getters. The two disagree for every viewer not on UTC.

Reproduced at runtime against the project's own helpers:

TZ=UTC url=2026-03-01 -> restaurant day = 2026-03-01
TZ=America/Los_Angeles url=2026-03-01 -> restaurant day = 2026-02-28
TZ=Etc/GMT+12 url=2026-03-01 -> restaurant day = 2026-02-28
TZ=Asia/Kolkata url=2026-03-01 -> restaurant day = 2026-03-01

Zones ahead of UTC break at the other end: toISOString() writes the previous calendar day into the URL, so picking 1 March in Asia/Kolkata stores from=2026-02-28.

Impact: A manager picks 1-3 March to reconcile a weekend's takings and the dashboard reports 28 Feb-2 March. It includes a day that is not theirs and drops 3 March entirely. Revenue, orders, top items, and every chart are wrong with no error. The picker label shows the shifted dates too, so the range looks internally consistent. This is exactly the rule AGENTS.md flags as having already cost a bug.

Fix: Keep the calendar day as a plain YYYY-MM-DD string in the URL and convert straight to an instant via the existing startOfLocalDate(key, zone). Never use a Date as a carrier for a calendar date. Add a test driving picker → URL → resolved instant under three zones.

# Money

H-8. Order and invoice totals are never rounded to currency minor units src/lib/calculation.ts:490, :499, :506; persisted at src/app/(menu)/actions/order.ts:254-260 and src/lib/invoices.ts:392. Only display and the payment/balance layer round to 2 decimal places. An order of ₹33.33 at 18% GST stores total = 117.9882 while the customer pays ₹117.99. Across 1,000 such orders the revenue tile reports ₹117,988.20 and the payments tile ₹117,990.00: a growing gap with no explanation on any screen. For INR the stored value is not expressible in legal tender. Fix: Quantize line and invoice totals at the point of write, allocating the per-line residual so lines sum to the invoice.

H-9. Tax components do not sum to the invoice's total tax (CGST + SGST ≠ Tax) src/lib/calculation.ts:154-181, :291-305, :457-463. Components accumulate at full precision and round only at display, with no largest-remainder allocation. In inclusive mode there is a second drift: calculatedTax is derived as finalTotal − subtotal while the breakdown is subtotal × rate. This is the default Indian configuration: setup-india-tax-config.ts creates every GST class with includedInPrice: true and a split CGST/SGST. Three items at ₹100 inclusive GST 5% yields CGST ₹7.14 + SGST ₹7.14 against a tax line of ₹14.29. Fix: Round each component to minor units and allocate the residual so components sum exactly. Persist the resolved per-component amount on invoice_item_tax_rates so a reprint cannot re-derive a different split.

H-10. A sub-cent payment creates an unrefundable, unvoidable invoice src/app/(app)/actions/invoices.validation.ts:40-44; src/app/(app)/actions/invoices.ts:1042-1065. Payment amounts accept 8 decimal places and persist unrounded, but every business comparison rounds to 2. Record 100.005 on a ₹200 invoice: it passes the overpayment guard and stores 100.00500000. The UI then prefills 100.00, which leaves the payment partially_refunded forever and blocks voiding the invoice; the computed remaining of 100.01 produces a negative amountPaid that violates a CHECK and surfaces as a masked internal error. Both branches verified numerically. Fix: Quantize on the way in and tighten the regex to 2 decimal places.

M-30 A discount can drive an invoice negative, and percentage discounts stack past 100% because each applies to the same untouched base. Verified: a ₹10 line with a ₹50 flat discount yields total −47.20. Latent, since nothing writes discounts yet. src/lib/calculation.ts:238-268

M-31 Tax exemptions can produce negative tax; the taxable base has no floor at zero and per-unit exemptions are not capped at the line amount. Latent. src/lib/calculation.ts:316-346

# Check first

M-27 Currency and country are editable after orders and invoices exist. Historical rows store bare decimals rendered with the live restaurant's currency, so flipping INR to USD reprices every historical invoice on screen and erases the GSTIN already printed on issued tax invoices. Dashboard aggregates have no currency predicate at all. (app)/actions/restaurants.ts:411-415

M-32 "Revenue by category" and "Top items by revenue" include cancelled and in-flight orders while the Revenue KPI does not. The same screen shows a category breakdown summing higher than the headline, with no disclosure. (app)/actions/dashboard.ts:303, :317

M-37 AddOnDialog seeds its selection from a useMemo over the record object, the exact pattern AGENTS.md forbids. Latent only because both callers happen to pass a stable item. react-hooks/set-state-in-effect is globally disabled, so lint cannot catch this class. src/components/add-on-dialog.tsx:68
