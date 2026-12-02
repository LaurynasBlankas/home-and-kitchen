# Home & Kitchen

A Next.js App Router application for a private household essentials tracker and a shared recipe shelf. It uses Neon PostgreSQL through Drizzle, Auth.js OAuth sign-in, and Gemini structured recipe extraction.

## Structure

- `src/app` — responsive UI and App Router endpoints
- `src/auth.ts` — Google/GitHub Auth.js setup and server-side owner check
- `src/db/schema.ts` — OAuth tables, `home_items`, `kitchen_recipes`, `visitor_demo_recipes`, and `rate_limits`
- `src/lib/recipe.ts` — URL validation, bounded page fetch, JSON-LD parsing, and Gemini extraction
- `drizzle.config.ts` — Drizzle migration configuration

## Run locally

1. Copy `.env.example` to `.env.local` and fill in the Neon connection string, Auth.js secret, OAuth credentials, Gemini key, owner email list, and cron secret.
2. Register OAuth callback URLs as `http://localhost:3000/api/auth/callback/google` and `http://localhost:3000/api/auth/callback/github` (use the corresponding production host in deployment settings).
3. Install packages with `npm install`.
4. Create and apply the database migration with `npm run db:generate` and `npm run db:migrate`.
5. Start with `npm run dev`.

Set `OWNER_EMAILS` to a comma-separated list of lowercase or mixed-case verified email addresses. The server normalizes them before comparison. Google `email_verified` is checked from the provider profile; GitHub's verified email list is checked through its authenticated user-email endpoint.

## Deploy

Deploy the repository to Vercel, configure the same environment variables, and use the Vercel Postgres-compatible Neon `DATABASE_URL`. `vercel.json` schedules cleanup hourly; the cron route requires `Authorization: Bearer $CRON_SECRET`. Visitor recipe rows expire after 24 hours and are also removed opportunistically during Kitchen API requests. Rate-limit records are removed after 24 hours.

Owner backups are downloaded from the header's **Backup** button as JSON. **Restore** accepts a version 1 backup and upserts records by ID. Keep a copy of the original backup before restoring.

## Security notes

The Home API checks the server-side owner session on every request. Kitchen visitor rows are scoped to a random, HTTP-only visitor cookie and never appear in the curated public recipe list. Recipe fetches reject private IP destinations, revalidate redirects, time out after six seconds, and cap bodies at 2 MB; only 12,000 characters are sent to Gemini with a 2,000-token output cap. Configure your deployment's trusted proxy so `x-forwarded-for` reflects the actual client address.
