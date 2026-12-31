# Grubbitt

Grubbitt is a multi-tenant restaurant operations platform. Guests scan table QR codes to browse menus and place orders. Restaurant teams manage menus, service, invoices, payments, reports, and staff access from one dashboard.

This repository contains the customer menu, restaurant dashboard, platform admin panel, documentation, emails, and supporting services.

The source code lives at [github.com/ejekanshjain/twilight-halo](https://github.com/ejekanshjain/twilight-halo). It is source available, not open source. See [License](#license) before you use it.

## Technology

The application uses:

- **Application**: Next.js, React, and TypeScript
- **Interface**: Tailwind CSS, shadcn/ui, and TanStack Query
- **Data**: PostgreSQL and Drizzle ORM
- **Authentication**: Better Auth with system and restaurant roles
- **Validation and actions**: Zod and next-safe-action
- **Runtime and tests**: Bun and PGlite
- **Storage and email**: Cloudflare R2 and Nodemailer

## Architecture

Next.js route groups separate each product surface:

| Directory             | Route                | Purpose                                      |
| --------------------- | -------------------- | -------------------------------------------- |
| `src/app/(marketing)` | `/`                  | Marketing, pricing, contact, and legal pages |
| `src/app/(auth)`      | `/login`, `/profile` | Authentication and account pages             |
| `src/app/(app)`       | `/app/*`             | Restaurant management dashboard              |
| `src/app/(admin)`     | `/admin/*`           | Platform administration                      |
| `src/app/(menu)`      | `/m/*`               | Public QR menu and guest ordering            |
| `src/app/docs`        | `/docs/*`            | Product documentation                        |

Shared code has clear responsibilities:

- `src/components`: shared interface components
- `src/lib`: business rules, access checks, formatting, storage, and integrations
- `src/db`: schema, relations, enums, and database connection
- `src/emails`: React Email templates
- `tests`: focused integration and unit tests

Server actions sit beside their routes in `actions` directories. Each protected action validates input, enforces the correct role, and records one structured event. Page and layout files fetch data through actions instead of importing the database.

## Local setup

Install these prerequisites:

- [Bun](https://bun.sh/)
- [PostgreSQL](https://www.postgresql.org/) with an empty local database, such as [Postgres.app](https://postgresapp.com/) on macOS
- OAuth credentials for GitHub and Google (optional)
- SMTP credentials and a Google Generative AI API key

Then prepare the application:

```bash
git clone https://github.com/ejekanshjain/twilight-halo.git
cd twilight-halo
bun install
cp .env.example .env.local
```

Update `.env.local` with working credentials. Cloudflare R2 variables are optional. Without them, development uploads use data URLs.

Apply the database schema and add starter data:

```bash
bun run db:push
bun run db:seed
```

Start the development server:

```bash
bun run dev
```

Open [http://localhost:3000](http://localhost:3000). Use `bun run db:seed:demo` when you need the configured days of sample restaurant data.

## Self-hosting with Docker

This guide deploys the `Dockerfile` in this repository behind a reverse proxy. To use Vercel, see [Deploy on Vercel instead](#deploy-on-vercel-instead). Read the [license](#license) first: you may run Grubbitt for your own business, but not sell it or offer it as a competing service.

You need:

- a server that builds Docker images, with a reverse proxy that serves your domain over HTTPS
- an empty PostgreSQL database that the container and your computer can both reach
- an SMTP account, because sign-in links arrive by email
- [Bun](https://bun.sh/) on your computer, to set up the database

### 1. Set up the database

Clone the repository on your computer, run `bun install`, and copy `.env.example` to `.env`. Set `DATABASE_URL` in `.env` to your server's database.

**Before you seed, open `src/scripts/seed.ts` and replace both `superadmin` email addresses with addresses you control.** Whoever owns those addresses gets full control of your installation. The seed is the only step that creates plans, and new restaurants need a plan.

```bash
bun run db:push   # Create the tables
bun run db:seed   # Add plans, your superadmins, and three sample restaurants
```

Sign in as a superadmin later to delete the sample restaurants.

### 2. Set the environment variables

Add these to the container in your hosting dashboard:

| Variable                                             | Value                                                             |
| ---------------------------------------------------- | ----------------------------------------------------------------- |
| `APP_ENV`                                            | `production`                                                      |
| `DATABASE_URL`                                       | Your PostgreSQL connection string                                 |
| `BETTER_AUTH_URL`                                    | Your public address, such as `https://menu.example.com`           |
| `BETTER_AUTH_SECRET`                                 | A random value from `openssl rand -base64 32`                     |
| `BETTER_AUTH_GITHUB_ID`, `BETTER_AUTH_GITHUB_SECRET` | Optional. GitHub OAuth app credentials                            |
| `BETTER_AUTH_GOOGLE_ID`, `BETTER_AUTH_GOOGLE_SECRET` | Optional. Google OAuth client credentials                         |
| `EMAIL_SERVER_HOST`, `EMAIL_SERVER_PORT`             | SMTP server                                                       |
| `EMAIL_SERVER_USER`, `EMAIL_SERVER_PASSWORD`         | SMTP login                                                        |
| `EMAIL_FROM`                                         | The address your emails come from                                 |
| `GOOGLE_GENERATIVE_AI_API_KEY`                       | Key for menu import and theme generation                          |
| `WORKFLOW_TARGET_WORLD`                              | `@workflow/world-postgres`                                        |
| `R2_*` (optional)                                    | All five Cloudflare R2 values, to keep images out of the database |
| `GA_MEASUREMENT_ID` (optional)                       | Google Analytics ID                                               |

**Set every required variable.** The image falls back to the public placeholders in `.env.example`, so a missing `BETTER_AUTH_SECRET` lets anyone forge a sign-in.

The build writes `APP_ENV`, `BETTER_AUTH_URL`, `R2_PUBLIC_URL`, and `GA_MEASUREMENT_ID` into prebuilt pages. Make these four available at build time too, and rebuild after you change one.

The sign-in page shows GitHub or Google only when you set both its ID and secret. Without them, people sign in by email.

Register the callback address of each one you use:

```text
https://your_domain_here/api/auth/callback/github
https://your_domain_here/api/auth/callback/google
```

### 3. Block the job address

The app sends its emails as background jobs. `WORKFLOW_TARGET_WORLD` stores those jobs in your database, so they survive restarts. Its job address has no authentication: anyone who reaches it can send email from your address.

Block `/.well-known/workflow/v1/flow` at your reverse proxy for HTTP and HTTPS. The app calls it from inside the container, so the block doesn't affect your emails. Return `403` or `404` for that exact path, and leave the rest of `/.well-known/` open: HTTPS certificates and AI tool sign-in use it.

If your domain is proxied through Cloudflare, you can add the block there:

1. Go to **Security > Security rules** and create a custom rule.
2. Select **Edit expression** and paste the expression below.
3. Set the action to **Block** and deploy the rule.
4. Leave **Normalize incoming URLs** on, so encoded spellings of the path match the rule. Cloudflare turns it on by default, under **Rules > Settings > URL Normalization**.

```text
http.request.uri.path contains "/.well-known/workflow/v1/flow"
```

The rule covers only traffic that passes through Cloudflare. In your server's firewall, allow ports `80` and `443` only from [Cloudflare's IP ranges](https://www.cloudflare.com/ips/).

### 4. Deploy and check

Point your proxy at port `3000`, and don't publish that port on the server: direct traffic skips the block. Deploy from Git or a clean clone, because the build copies files such as `.env.local` into the image. The container creates the job tables, then starts the app.

Confirm that the job address returns the `403` or `404` you set:

```bash
curl -i -X POST https://your_domain_here/.well-known/workflow/v1/flow
```

Then request a sign-in link with your superadmin email and open `/admin`.

### Update

Back up the database first. Pull the new version on your computer, run `bun run db:push`, and review any data loss it warns about. Then redeploy. Check the job address again after you change your domain or proxy settings.

### Deploy on Vercel instead

Set the same variables, but leave out `WORKFLOW_TARGET_WORLD` and skip step 3. Vercel runs the jobs on its own queue and keeps the job address private.

## Commands

Use these commands during development:

| Command              | Purpose                             |
| -------------------- | ----------------------------------- |
| `bun run dev`        | Start the development server        |
| `bun test`           | Run tests with in-memory PostgreSQL |
| `bun run test:real`  | Run tests against `DATABASE_URL`    |
| `bun run lint`       | Run ESLint                          |
| `bun run type-check` | Check TypeScript                    |
| `bun run format`     | Format source and test files        |
| `bun run build`      | Create a production build           |
| `bun run db:push`    | Apply the Drizzle schema            |
| `bun run db:studio`  | Open Drizzle Studio                 |
| `bun run db:seed`    | Add starter data                    |
| `bun run db:reset`   | Reset and reseed the database       |
| `bun run email:dev`  | Preview email templates             |
| `bun run video`      | Record the homepage product video   |

Before opening a pull request, run:

```bash
bun test
bun run lint
bun run type-check
bun run build
```

Review the diff for secrets, unrelated changes, and customer-facing copy before requesting review.

## Product video

The homepage demo plays a narrated product tour of about 100 seconds. The recorder in `src/video` films the real app on your machine, then mixes in the voice clips and music from `src/video/audio`. It writes the finished files to `public/video`.

Before you record, you need:

- a local database seeded with `bun run db:seed`, with `APP_ENV` left at `development`
- ffmpeg, and Chrome, Chromium, Brave, or Edge

Record against a production build, not the dev server. The recorder rebuilds each page to show it inside the video frame, and a dev server page then never becomes interactive. Build and start the app in one terminal:

```bash
bun run build
bun run start           # Serves the app on http://localhost:3000
```

Then run these commands in order in a second terminal:

```bash
bun run video:data      # Refresh the sample data and sign the recorder in
bun run video -- --dry  # Rehearse every scene without recording
bun run video:data      # Clear the order the rehearsal placed
bun run video           # Record every scene and export the video
bun run video:check     # Find flashes and write a contact sheet
```

The rehearsal runs every scene once and catches a broken scene before the 20-minute recording. It saves one screenshot per scene to the system temp folder, and one where a scene fails. It also places and bills a real order, so refresh the data again afterwards. Rebuild and restart the app after any code change, since the production build doesn't reload.

A full recording takes about 20 minutes, including a 25s rest between scenes. To redo one scene, refresh the data and pass its key, such as `bun run video -- bill`.

To change narration, edit the scene's lines in `src/video/tour.config.ts`. Record or generate the new clip in a voice that matches the others. Save it as MP3 under `src/video/audio`, named after the line's key, then record the video again. After each export, `src/video/grubbitt-tour.script.md` shows whether every line fits its scene.

## Implement a change

Follow this path for product changes:

1. Find the matching route under `src/app` and read its nearby actions and components.
2. Add or update a focused test before changing behavior.
3. Put shared limits and repeated values in `src/lib/constants.ts` or the matching registry.
4. Validate action input with Zod and select the narrowest action client in `src/lib/safe-action.ts`.
5. Enforce restaurant access with helpers from `src/lib/restaurant-access.ts`.
6. Throw `AppError` for expected failures and give customers a clear next step.
7. Wrap new actions with `withWideEvent` and exclude secrets from event attributes.
8. Update `src/app/docs` when restaurant teams can see the change.
9. Format the files you touched, then run the relevant checks.

Read [AGENTS.md](AGENTS.md) before making a substantial change. It documents authorization, quotas, money, time zones, file storage, testing, and project writing rules.

## Important rules

Keep these rules in mind while you work:

- Never import `~/db`, `~/env`, or `drizzle-orm` into a client component
- Never use JavaScript numbers for money; use decimal strings and `src/lib/money.ts`
- Render and aggregate restaurant data in the restaurant’s time zone
- Check plan limits before creating limited resources
- Add an indexed foreign key and an explicit delete action for every relationship
- Use `src/lib/toast-message.ts` for customer-facing toasts
- Use vegetarian dishes in fixtures, placeholders, previews, and documentation

## License

Grubbitt is source available under the [PolyForm Shield License 1.0.0](LICENSE.md). You may:

- read, run, and modify the code
- run it for your own restaurant or business
- share copies, as long as you include the license and its `Required Notice` line

You may not sell Grubbitt or offer any product that competes with it. That includes a hosted or managed version, a resold copy, and a free alternative built from this code.

Copyright 2026 Ekansh Jain.
