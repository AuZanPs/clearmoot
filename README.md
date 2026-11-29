# Clearmoot

Sign-ups, payments, check-in and a public money report for community events.
One link for participants to sign up and pay, a QR ticket for check-in, and a
public report built from every rupiah in and out. No cut per ticket.

- Why this product: [docs/RESEARCH.md](docs/RESEARCH.md)
- What it does and the plans: [docs/PRODUCT.md](docs/PRODUCT.md)
- Every endpoint: [docs/API.md](docs/API.md)

## Stack

- `apps/web`: Astro 7 (static app shell) with React 19, React Router 7,
  TanStack Query 5, Tailwind CSS 4, Hugeicons, `uqr` for QR codes
- `apps/api`: Hono on Cloudflare Workers, Drizzle on Cloudflare D1, Better
  Auth (email and password), Zod 4, R2 for receipts and transfer proofs,
  Midtrans Snap for payments
- `packages/shared`: Zod schemas, API types, plans and the report calculation

In production one Worker serves the built web app as static assets and the
API under `/api/*`.

## Run it locally

Requires Node.js 22+ and pnpm 11.

```bash
pnpm install
cp apps/api/.dev.vars.example apps/api/.dev.vars   # then fill in the secrets
pnpm db:migrate:local
pnpm dev
```

The web app runs on `http://localhost:5173` and proxies `/api` to the Worker
on `http://localhost:8787`. Set `BETTER_AUTH_URL=http://localhost:5173` in
`.dev.vars` when you use the web app through Vite.

To try the paid features locally, raise a community's plan by hand:

```bash
cd apps/api
npx wrangler d1 execute DB --local --command \
  "update communities set plan='community', plan_until=(unixepoch()*1000+30*86400000)"
```

## Checks

```bash
pnpm typecheck
pnpm test
pnpm build
node scripts/smoke.mjs   # end to end, against `pnpm dev:api` on a fresh local database
```

## Payments

**Participants** pay the community directly. On Community and Pro the
organizer pastes their own Midtrans server key under Settings; it is stored
AES-GCM encrypted with `DATA_KEY`. Each Snap request asks Midtrans to append
Clearmoot's notification URL (`/api/payments/midtrans/notify`), so organizers
don't have to change their Midtrans dashboard. Every notification is checked
against its SHA-512 signature and then re-read from the Midtrans status API
before anything is marked paid. On Free, participants transfer manually and
upload a proof that the organizer approves.

**Organizers** pay for Clearmoot through its own Midtrans account
(`MIDTRANS_SERVER_KEY`). Leave it empty and checkout is switched off. Use
sandbox keys from `dashboard.sandbox.midtrans.com` until you go live;
`MIDTRANS_IS_PRODUCTION=true` switches to production.

Gateway fees are not in Midtrans notifications, so the report shows an
estimate from published rates and labels it as one
(`packages/shared/src/money.ts`).

## Protections

- Fixed-window rate limits stored in D1 on sign-in, sign-up, public
  registration, payment and proof upload.
- Writes to `/api/*` from another origin are refused (payment notifications
  and auth are exempt).
- CSV exports escape cells that would run as spreadsheet formulas.
- Uploads are limited to 5 MB of JPEG, PNG, WebP, HEIC or PDF.

## Deploy to Cloudflare

Nothing here has been created in a Cloudflare account yet.

1. `cd apps/api && npx wrangler d1 create clearmoot` and paste the id into
   `[[env.production.d1_databases]]` in `wrangler.toml`.
2. `npx wrangler r2 bucket create clearmoot-uploads`.
3. Set secrets for production:
   `npx wrangler secret put BETTER_AUTH_SECRET --env production` (and
   `BETTER_AUTH_URL=https://your-domain`, `DATA_KEY`, `MIDTRANS_SERVER_KEY`,
   `MIDTRANS_IS_PRODUCTION`). Update `APP_URL` under
   `[env.production.vars]`.
4. `pnpm db:migrate:remote` from `apps/api`.
5. `pnpm -F @clearmoot/api deploy` builds the web app and deploys the Worker.
6. Point your domain at the Worker in the Cloudflare dashboard.

## Not built yet

- Email (verification, password reset, ticket by email). Better Auth is ready
  for it; tickets are shared by link and WhatsApp for now.
- Automatic subscription renewal; a paid period simply ends.
- Camera scanning on the check-in screen; it takes the code from a keyboard
  or a hardware scanner.
- Refund handling inside Midtrans; refunds are settled by the organizer and
  noted in the report.

## License

Proprietary. See [LICENSE](LICENSE).
