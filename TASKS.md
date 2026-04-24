```
Go over this project and know about it and what we are going to build. Read the README.md file and the db schema to know what all things we gotta going to build in this project. After that see all the things that we have done and implemeted and what all things are left to be made. Finally make me a TASKS.md file and list all the things and features that are built and completed and put check mark against them and add all the things that are left to be done.
```

# Twilight Halo — Tasks & Roadmap

A multi-tenant SaaS platform for restaurants: digital menus via QR, table-side
ordering, billing/invoicing, and tenant management. Markets: India + USA.

This file tracks what is **built**, what is **partially built**, and what is
**still to do**. Check ([README.md](README.md) and [src/db/schema.ts](src/db/schema.ts)
for the source of truth on intended scope.)

Legend: `[x]` done · `[~]` partial · `[ ]` not started

---

## 1. Foundation & Tooling

- [x] Next.js 16 + React 19 + TypeScript app scaffold
- [x] Tailwind CSS 4 + shadcn/ui primitives ([src/components/ui/](src/components/ui/))
- [x] Drizzle ORM + Postgres ([drizzle.config.ts](drizzle.config.ts), [src/db/](src/db/))
- [x] Typed env via `@t3-oss/env-nextjs` ([src/env.ts](src/env.ts))
- [x] ESLint + Prettier + tsgo type-check pipeline
- [x] Dockerfile for containerized builds
- [x] OpenTelemetry instrumentation hook ([src/instrumentation.ts](src/instrumentation.ts), [src/lib/otel.ts](src/lib/otel.ts))
- [x] React Query provider ([src/components/react-query-provider.tsx](src/components/react-query-provider.tsx))
- [x] Theme provider + dark/light toggle
- [x] DB scripts: `db:push`, `db:seed`, `db:reset`, `db:studio` ([src/scripts/](src/scripts/))
- [x] Workflow async job runtime (`workflow` + `@workflow/world-postgres`)
- [ ] CI pipeline (lint / type-check / build / test on push)
- [ ] Test framework setup (no tests in repo)
- [ ] E2E tests (Playwright) for critical flows (ordering, checkout)

---

## 2. Database Schema ([src/db/schema.ts](src/db/schema.ts))

- [x] Users, sessions, accounts, verifications (Better Auth tables)
- [x] Plans, plan prices (multi-currency, monthly/annual), subscriptions, subscription invoices
- [x] Payment gateways (Test / Razorpay / Stripe)
- [x] Restaurants, restaurant users (owner/staff), restaurant tables, restaurant feedbacks
- [x] Menu categories, menu items, menu item images
- [x] Menu item add-on groups + add-ons
- [x] Carts, cart items, cart item add-ons
- [x] Checkouts (with full customer + gateway data)
- [x] Sales orders + items + add-ons + discounts + tax rates
- [x] Invoices + items + add-ons + discounts + tax rates
- [x] Payments
- [x] Tax classes + tax rates (GST interstate/intrastate, exemptions)
- [x] Support tickets + threaded messages
- [x] Contact leads, general feedbacks
- [x] Document number counters (orders, invoices, payments, tickets, sub-invoices)
- [x] Drizzle relations defined ([src/db/relations.ts](src/db/relations.ts))
- [x] Postgres enums for statuses, types, billing cycles ([src/db/enum.ts](src/db/enum.ts))

---

## 3. Authentication & Authorization

- [x] Better Auth setup ([src/lib/auth.ts](src/lib/auth.ts))
- [x] Email + password sign-in
- [x] Magic link sign-in (via email service)
- [x] OAuth: GitHub
- [x] OAuth: Google
- [x] Account linking
- [x] Email validation middleware on magic-link
- [x] Welcome email on signup
- [x] `admin` plugin (root user / impersonation)
- [x] `anonymous` plugin (guest carts)
- [x] `lastLoginMethod` plugin
- [x] Custom user fields: `phone`, `isAnonymous`
- [x] Three-tier server-action clients ([src/lib/safe-action.ts](src/lib/safe-action.ts)): `actionClient`, `authActionClient`, `adminActionClient`
- [x] Restaurant-level RBAC (owner/staff role on `restaurantUsers`)
- [x] Plan/quota enforcement for restaurants, tables, menu items, staff, orders ([src/lib/plan-limits.ts](src/lib/plan-limits.ts))
- [ ] Email verification UX flow (verify-email page + resend)
- [ ] Password reset flow (forgot password page + email)
- [ ] Two-factor authentication (TOTP)
- [ ] Fine-grained per-permission RBAC for staff (e.g., can refund, can void)
- [ ] Better Auth `organization` plugin (currently single owner per restaurant)
- [ ] Staff invitation flow (invite by email → accept link)

---

## 4. Marketing Site ([src/app/(marketing)/](<src/app/(marketing)/>))

- [x] Landing page ([src/app/(marketing)/page.tsx](<src/app/(marketing)/page.tsx>))
- [x] Contact us page + lead capture form
- [x] Privacy policy page
- [x] Terms of service page
- [x] Site footer
- [ ] Pricing page (rendered from `plans` table)
- [ ] Features page
- [ ] About / blog
- [ ] SEO metadata + OG images per route

---

## 5. Auth Pages ([src/app/(auth)/](<src/app/(auth)/>))

- [x] Login page (email, magic-link, GitHub, Google)
- [ ] Dedicated sign-up page
- [ ] Forgot-password page
- [ ] Verify-email page
- [ ] Accept-invitation page (for staff)

---

## 6. Restaurant Manager App ([src/app/(app)/](<src/app/(app)/>))

### Restaurant lifecycle

- [x] List my restaurants ([app/page.tsx](<src/app/(app)/app/page.tsx>))
- [x] Create new restaurant ([app/new](<src/app/(app)/app/new/>))
- [x] Update restaurant settings (address, timezone, GSTIN/PAN, currency)
- [ ] Delete / archive restaurant
- [ ] Restaurant logo upload + branding

### Per-restaurant features

- [x] Restaurant dashboard page ([[restaurantId]/dashboard](<src/app/(app)/app/[restaurantId]/dashboard/>))
- [x] Menu category management (CRUD, reorder, images)
- [x] Menu item management (CRUD, status, type veg/non-veg/egg/vegan, tax class)
- [x] Menu item images (multiple per item)
- [x] Menu item add-on groups + add-ons (required/optional, min/max)
- [x] AI-assisted menu extraction (parse uploaded menu via `@ai-sdk/google`)
- [x] Tables CRUD + slug generation for QR
- [x] Order list + status transitions (pending → preparing → ready → completed → cancelled)
- [ ] QR code rendering / printable QR sheet (`qrcode.react` is installed but no QR component found)
- [ ] Real-time order notifications (push / sound) for staff
- [ ] Order detail / edit page (currently only list view)
- [ ] Tax classes & tax rates UI (schema present, no admin UI)
- [ ] Discount / coupon UI (schema supports inline discounts only)
- [ ] Staff management (invite, list, remove staff per restaurant)
- [ ] Payment gateway connect UI per restaurant (Razorpay / Stripe keys)
- [ ] Restaurant subscription / billing page
- [ ] Sales reports & analytics dashboards (revenue, top items, etc.)
- [ ] Invoice list + reprint / resend
- [ ] Customer feedback inbox (per restaurant)

---

## 7. Customer (Diner) Experience ([src/app/(menu)/](<src/app/(menu)/>))

- [x] QR-accessible menu page `/m/[restaurant]/[table]`
- [x] Cart actions: add / remove / update items + add-ons ([actions/cart.ts](<src/app/(menu)/actions/cart.ts>))
- [x] Persistent session-based cart
- [x] Checkout action with tax calculation (inclusive/exclusive, GST)
- [x] Tax & discount calculation engine ([src/lib/calculation.ts](src/lib/calculation.ts))
- [ ] Polished menu UI (categories nav, search, filters by veg/non-veg)
- [ ] Cart drawer / checkout UI
- [ ] Customer contact capture form (name, phone, email) at checkout
- [ ] Pay-now flow (Stripe / Razorpay redirect or embedded element)
- [ ] Order tracking page for diner ("your order is being prepared")
- [ ] Submit restaurant feedback / rating after order
- [ ] Bill / invoice viewer for diner

---

## 8. Admin Panel ([src/app/(admin)/](<src/app/(admin)/>))

- [x] Restaurants list & management
- [x] Users list + create + edit
- [x] Plans CRUD
- [x] Subscriptions list & manual management
- [x] Payment gateways global config
- [x] Contact leads inbox
- [x] Feedbacks inbox
- [x] Support tickets queue
- [~] Admin dashboard (stub: "Hello Admin" — needs platform metrics)
- [ ] Support ticket detail / reply UI (schema for messages exists)
- [ ] Plan price editor (multi-currency rows, effective-from)
- [ ] Subscription invoice viewer
- [ ] Platform-wide analytics (MRR, churn, active restaurants, GMV)
- [ ] Feature flags admin (toggle per plan)
- [ ] Audit log viewer
- [ ] Email/notification template editor

---

## 9. Payments & Billing

### Stripe (USA)

- [x] SDK wired ([src/lib/stripe.ts](src/lib/stripe.ts))
- [x] Schema fields: `stripePriceId` on plan prices, `stripeCustomerId` on users
- [ ] Checkout Session creation for SaaS subscription signup
- [ ] Webhook handler `/api/webhooks/stripe` (invoice.paid, customer.subscription._, payment_intent._)
- [ ] Customer portal link (manage card / cancel / upgrade)
- [ ] PaymentIntent creation for diner order checkout
- [ ] Refund handling

### Razorpay (India)

- [x] SDK wired ([src/lib/razorpay.ts](src/lib/razorpay.ts))
- [x] Schema fields: `razorpayPlanId` on plan prices, `razorpayCustomerId` on users
- [ ] Subscription create + activation flow
- [ ] Webhook handler `/api/webhooks/razorpay` (subscription.activated, payment.captured, refund.processed)
- [ ] Order create + payment verification (signature check)
- [ ] Refund handling

### Subscription billing

- [x] `subscriptions` + `subscriptionInvoices` tables with idempotency
- [ ] Subscription signup flow (pick plan → checkout → activate)
- [ ] Plan upgrade/downgrade with prorated charge
- [ ] Cancel-at-period-end + resume
- [ ] Trial period support
- [ ] Dunning / failed-payment retry emails
- [ ] PDF subscription invoice generation

---

## 10. Notifications & Messaging

- [x] Nodemailer SMTP transport ([src/lib/nodemailer.ts](src/lib/nodemailer.ts))
- [x] React-Email templating ([src/emails/](src/emails/))
- [x] Templates: welcome, magic-link, test
- [x] Async dispatch via Workflow ([src/lib/email-service.ts](src/lib/email-service.ts))
- [ ] Templates: order received, order ready, invoice, password reset, staff invite, feedback request
- [ ] SMS integration (e.g., Twilio / MSG91)
- [ ] WhatsApp integration (Twilio / Meta WABA)
- [ ] In-app notifications + bell UI
- [ ] User preferences (email/SMS/WA opt-in per category)

---

## 11. Invoicing

- [x] Invoice schema (header, items, add-ons, discounts, tax rates)
- [x] Invoice counter for sequential numbering
- [x] Tax engine: GST inclusive/exclusive, exemptions, discounts before/after tax
- [ ] Generate invoice on order completion (action + workflow)
- [ ] PDF rendering of invoice
- [ ] Auto-send invoice to customer via email / SMS / WhatsApp
- [ ] Re-send / download invoice from manager UI
- [ ] Credit notes / refund invoices

---

## 12. Reporting & Analytics

- [ ] Per-restaurant: daily/weekly/monthly sales
- [ ] Per-restaurant: top items, top categories
- [ ] Per-restaurant: average ticket size, table turnover
- [ ] Per-restaurant: payment-mode breakdown
- [ ] Platform-wide: MRR, ARR, churn, conversion
- [ ] CSV / Excel export
- [ ] Scheduled email reports

---

## 13. Support & Feedback

- [x] Public contact-leads form
- [x] Admin contact-leads inbox
- [x] Support ticket schema + admin queue
- [x] Restaurant feedback schema (`restaurantFeedbacks`)
- [x] General feedback schema (`feedbacks`)
- [ ] Customer-facing "create support ticket" page
- [ ] Ticket detail with threaded message reply UI
- [ ] Email notifications on ticket events
- [ ] Knowledge base / help center

---

## 14. Security & Compliance

- [x] Plan-quota assertions before mutation
- [x] Server actions validate input with Zod
- [x] Auth-injected action clients prevent unauthenticated mutations
- [ ] Rate limiting on public endpoints (login, contact, magic-link)
- [ ] Webhook signature verification (Stripe / Razorpay)
- [ ] Audit log of admin / staff sensitive actions
- [ ] Secrets at rest: encrypt stored payment gateway credentials in `paymentGateways`
- [ ] GDPR / DPDP: data export + delete-account flow
- [ ] Backup & restore runbook
- [ ] Vulnerability scanning in CI (npm audit / snyk)

---

## 15. Deployment & Ops

- [x] Dockerfile present
- [ ] docker-compose for local dev (Postgres + app)
- [ ] Production deployment guide
- [ ] DB migration workflow (drizzle-kit migrate vs push)
- [ ] Environment-specific configs (staging / prod)
- [ ] Logging strategy (structured logs)
- [ ] Error tracking (Sentry or similar) wired to OTEL
- [ ] Health check endpoint
- [ ] Uptime monitoring

---

## Summary

| Area                                     | Status                                   |
| ---------------------------------------- | ---------------------------------------- |
| Foundation & schema                      | ✅ Strong, comprehensive                 |
| Auth (email / OAuth / magic)             | ✅ Working                               |
| Menu / categories / tables / orders CRUD | ✅ Working                               |
| Tax & calculation engine                 | ✅ Working                               |
| Diner ordering UX                        | 🟡 Skeleton — UI + checkout flow needed  |
| Payments (Stripe / Razorpay)             | 🟡 SDKs wired, no checkout/webhook flows |
| Subscription billing                     | 🟡 Schema ready, signup flow missing     |
| Invoicing PDF + dispatch                 | 🔴 Not started                           |
| SMS / WhatsApp                           | 🔴 Not started                           |
| Reporting / analytics                    | 🔴 Not started                           |
| Tests / CI                               | 🔴 Not started                           |

Roughly **~55% feature-complete**. The remaining ~45% is mostly the
revenue-critical paths (payments, subscriptions, invoice delivery) and the
operational layer (reporting, notifications beyond email, tests, CI).
