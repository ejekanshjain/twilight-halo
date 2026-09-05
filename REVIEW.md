# Pre-launch review

Findings from a read of every server action, the public menu flow, auth, storage, money, and deployment config on `main`. Type-check, lint, and the 741-test suite pass. Payment gateways are out of scope. Items are ordered by how much damage they do in production.

## Critical

- [ ] **Menu import from photos fails in production.** `next.config.ts` sets `serverActions.bodySizeLimit` to `undefined` when `APP_ENV=production`, which is the 1 MB default. `getItemsFromImages` in `src/app/(app)/actions/menu.ts` receives up to 10 images of 5 MB each as FormData, so every real import returns a 413. The base64 upload fallback in `src/components/file-upload.tsx` breaks the same way when R2 is not configured. Set an explicit limit in every environment.
- [ ] **Trial expiry takes a restaurant offline with no warning.** `grantTrial` in `src/lib/plan-assignments.ts` ends the trial after 14 days. After that every action throws "No active plan", and the public menu page returns 404 for every printed QR code. Nothing in the app shows the trial end date, no email goes out, and the admin dashboard has no expiring-soon list. Show the end date in the workspace, notify the owner ahead of time, and give admins a queue of restaurants expiring this week.
- [ ] **Restaurant creation succeeds with no plan when no trial plan exists.** `grantTrial` returns silently if no active plan is marked `trial`. The owner then gets "No active plan" on every page. Fail the creation with a clear message instead, and make sure a trial plan exists before launch.
- [ ] **Uploads never get cleaned up.** `cleanupTempUploads` in `src/lib/storage.ts` has no caller. Abandoned presigned uploads stay in R2, and because `assertStorageQuota` counts temp rows, they eat the restaurant's storage quota until it locks. `deleteRestaurantAction` also relies on this job to remove a deleted restaurant's files. Schedule it.
- [ ] **Dockerfile bakes placeholder secrets into the image.** It copies `.env.example` to `.env` before `bun run build`, so `BETTER_AUTH_SECRET=secret` and the example database URL are what the container runs with unless every variable is overridden. Remove that copy line, pin the `oven/bun` tag, and use a multi-stage build.

## High

- [ ] **No throttling on unauthenticated writes.** `createOrderAction`, `addToCart`, `submitContactForm`, and `submitOrderReviewAction` run on the plain `actionClient` with no rate limit. Clearing the guest cookie mints a new `guest_sessions` and `carts` row on every call, so one script can fill the database or place orders against a quota. Better Auth's built-in limiter covers `/api/auth` only and is per-process memory. Add a shared rate limiter in front of the public actions and the contact form.
- [ ] **AI endpoints are open to cost abuse.** `getItemsFromImages` needs only a session: no restaurant membership, no plan check, no per-user cap. `generateThemeFromPromptAction` checks the plan but has no cap either. A signed-up user can call Gemini in a loop on your API key. Require a restaurant the caller manages, and add a per-user daily limit.
- [ ] **Plan limits are bypassed at restaurant creation.** `createRestaurantAction` inserts up to 200 tables and 500 menu items without calling `assertTableQuota` or `assertMenuItemQuota`. A trial restaurant can start far above its limits. Check the quota against the trial plan before inserting.
- [ ] **Deleting a user crashes on a foreign key.** `restaurants.ownerId` and `file_uploads.uploadedBy` are `onDelete: 'restrict'`. The superadmin **Remove user** button (`admin.removeUser`) and Better Auth's `deleteUser` hit a raw Postgres error for anyone who owns a restaurant or ever uploaded a file. Either block deletion with a message that names the restaurants to transfer first, or reassign the rows.
- [x] **Image fields accept any string.** `imageUrlStringValidation` in `src/lib/validations.ts` only bounds length. A manager can save an external `https://` URL, and `next/image` then throws for a hostname outside `remotePatterns`, which crashes the public menu and the admin menu list for that restaurant. They can also send a `data:` URL of up to 5 MB even when R2 is configured, which bypasses the storage quota and inlines megabytes into every menu page load. When R2 is configured, accept only owned R2 keys. Otherwise accept only `data:image/*`.
- [ ] **Issued invoices are hard-deleted.** `deleteRestaurantAction` deletes `sales_orders` and `invoices`, which cascade to payments and refunds. Indian GST and most tax regimes require invoice retention for years. Soft-delete the restaurant, or export and archive the invoice snapshots before the delete.

## Medium

- [x] **A guest order can attach to a session that is closing.** `closeTableSessionWithInvoiceAction` locks the session row, but `getOrCreateActiveTableSession` in `src/app/(menu)/actions/order.ts` reads the active session without `FOR UPDATE`. An order placed during the close commits against an ended session and disappears from the live-session views. Lock the session row in the guest path, or re-check `endedAt` after insert.
- [ ] **Monthly order quota is enforced outside the transaction.** `assertOrderQuota` runs before `db.transaction` in both order paths, so concurrent guests can push a restaurant past `maxOrdersPerMonth`. Acceptable if you treat the limit as soft. Otherwise count inside the transaction with a restaurant-level lock.
- [ ] **A restaurant with no active menu items returns 404 on its QR codes.** `src/app/(menu)/m/[restaurant]/[table]/page.tsx` calls `notFound()` when `menuItems.data` is empty. A new restaurant that prints codes before publishing items sends guests to a dead page. Render the page with an empty-menu state instead.
- [x] **Admins can demote themselves and other admins.** `changeMemberRoleAction` and `removeMemberAction` allow an `admin` to change any non-owner membership, including their own. A restaurant can end up with the owner as the only manager without anyone intending it. Block self-demotion at least.
- [ ] **Invitation tokens and guest contact details end up in trace attributes.** `withWideEvent` flattens every action input into span attributes. `acceptInvitationAction` records `input.token`, and the order actions record guest email and phone. Errors and slow spans are exported to stdout today. Redact tokens and contact fields in `flattenForWideEvent`.
- [ ] **No security headers.** `next.config.ts` sets none. Add HSTS, `X-Content-Type-Options`, `X-Frame-Options` or `frame-ancestors`, and `Referrer-Policy`.
- [ ] **No error reporting.** `src/instrumentation.ts` exports error and slow spans to `ConsoleSpanExporter` only. Nothing pages you when orders start failing. Wire a real exporter or an error tracker.
- [ ] **Schema changes run through `drizzle-kit push`.** There are no migration files. `push` can drop or retype columns on a live database without review. Switch to generated migrations before the first post-launch schema change.

## Low

- [x] **CSV exports are open to formula injection.** `toCsv` in `src/lib/csv.ts` uses the default json2csv formatter, so a guest named `=HYPERLINK(...)` becomes a live formula when a manager opens the report in Excel. Use the `stringExcel` formatter from `@json2csv/formatters`.
- [ ] **`users.phone` is writable through Better Auth with no validation.** The field is `input: true` and `unique`, so a client call to `updateUser({ phone })` can set any string up to 20 characters and a duplicate produces a raw database error. Set `input: false` or validate in a `before` hook.
- [x] **Role filter strings reach an enum column unvalidated.** `getMembersAction` casts `filters.role` with `as any` into `inArray` on `restaurant_users.role`. An unknown value raises a Postgres error instead of a validation error. Use the role enum in the schema.
- [x] **`updateOrderItemsAction` has no upper bounds.** The `items` array and each `quantity` have no maximum. Staff-only, but a mistaken paste can create absurd totals. Reuse `MAX_ORDER_ITEMS` and a quantity cap.
- [ ] **Better Auth rate limiting is per instance.** If you run more than one container, configure database storage for the limiter.

## Content that is wrong today

- [ ] `README.md` describes Razorpay and Stripe integrations, SMS and WhatsApp invoices, and a single-owner role model. None of that is in the code.
- [ ] The privacy policy names Razorpay as a data processor before any gateway exists.
- [ ] `next.config.ts` still allows `images.unsplash.com` and `plus.unsplash.com`, marked `// test`. Only the seed script uses them.
