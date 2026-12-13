# MULTI MEGA — Cloudflare Workers + Neon PostgreSQL

**Brand:** MULTI MEGA  
**Tagline:** Shop Smart • Live Better.

Production-ready full-stack e-commerce storefront and `/admin` dashboard engineered specifically for **Cloudflare Workers (Free)** and **Neon PostgreSQL (Free)** — deployable **without a credit card** via Git integration or **"Deploy to Cloudflare"**, with optional **Cloudflare R2** object storage upgrade support.

> **Deploying from an iPhone browser with no terminal?** Follow **[`IPHONE-DEPLOYMENT-GUIDE.md`](./IPHONE-DEPLOYMENT-GUIDE.md)** step by step.

---

## One-Click & Git Deployment (Cloudflare Workers Builds)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/YOUR_USERNAME/YOUR_REPO)

*(Replace `YOUR_USERNAME/YOUR_REPO` with your public GitHub repository URL, or connect private repos directly via **Cloudflare Dashboard → Workers & Pages → Create → Workers → Continue with GitHub**.)*

### Cloudflare Workers Build Settings

| Setting | Value |
| :--- | :--- |
| **Build command** | `npm run build` |
| **Deploy command** | `npx wrangler deploy` |
| **Build output** | `./dist` *(configured via `wrangler.toml` `[assets]`)* |
| **Storage default** | `STORAGE_PROVIDER = "postgres"` *(cardless Neon DB media storage)* |
| **Required Secrets** | `DATABASE_URL` *(Neon Pooled URL)*, `SESSION_SECRET` *(32+ random chars)* |

Database tables (`001_initial`, `002_auth_rate_limits`) and initial categories, settings, hero slides, sections, banners, and pages **initialize automatically on the first request** — no manual CLI migration step required.

---

## Architecture

| Layer | Technology | Source Location | Notes |
| :--- | :--- | :--- | :--- |
| **Storefront & `/admin` UI** | React 19, Vite 8, Tailwind CSS v4 | `src/`, `index.html` | Served directly from Cloudflare Workers `[assets]` with SPA fallback |
| **Edge API & Media Router** | Cloudflare Workers (`workerd` + `nodejs_compat`) | `cloudflare/worker.ts`, `backend/router.ts` | Handles `/api/*` and `/media/*`; fast-paths R2 reads when enabled |
| **Auth & Security** | Web Crypto `PBKDF2-SHA256` + HMAC-SHA256 | `backend/auth.ts` | Hardware-accelerated (<10 ms Workers CPU limit); DB-backed rate limiting |
| **Database** | Neon PostgreSQL (`@neondatabase/serverless` + `pg`) | `backend/db.ts`, `db/migrations/` | WebSocket pooling in Workers + full SQL transactions; persistent across deploys |
| **Media Storage** | Neon `media_assets` (default) / Cloudflare R2 (optional) | `backend/storage/postgresAdapter.ts`, `r2BindingAdapter.ts` | Zero-card permanent storage at `/media/<uuid>.<ext>` |

---

## Local Development (`wrangler dev`)

1. Install dependencies:
   ```bash
   cd MULTI-MEGA-CLOUDFLARE-PRODUCTION
   npm install
   ```
2. Create local dev secrets & CLI env files:
   ```bash
   cp .dev.vars.example .dev.vars
   cp .env.example .env
   ```
   Fill in your Neon **Pooled** `DATABASE_URL` and a 64-character `SESSION_SECRET` (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
3. Start the full-stack Worker + Vite build locally (migrations auto-run on first request, or run `npm run db:migrate`):
   ```bash
   npm run build
   npm run dev:worker
   ```
   Open the local URL printed by Wrangler (typically `http://127.0.0.1:8787`) and visit `/admin` to create your administrator account.

---

## Database & Optional R2 Media Upgrade Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run db:migrate` | Applies `001_initial.sql` and `002_auth_rate_limits.sql` idempotently to Neon |
| `npm run db:seed` | Seeds default settings, categories, hero slides, sections, banners, and pages (set `SEED_DEMO_PRODUCTS=true` only if demo items are wanted) |
| `npm run db:backup` | Exports complete store JSON (settings, categories, products, variants, sales, banners, pages, orders, customers, subscribers) into `backups/` |
| `npm run db:restore -- --file=backups/multimega-backup-YYYY-MM-DD.json --mode=merge` | Safely merges backup into Neon (`--mode=replace` replaces catalog/content cleanly inside a transaction; never drops `administrators`) |
| `npm run media:migrate -- --from=postgres --to=r2` | Optional future upgrade: migrates uploaded images from Neon `media_assets` into Cloudflare R2 after uncommenting `[[r2_buckets]]` in `wrangler.toml` |

You can also export and restore JSON backups directly inside **`/admin` → Backup & Restore**.

---

## Troubleshooting

- **Admin login says `SESSION_SECRET ... is required`:** Add `SESSION_SECRET` (minimum 16 chars, recommended 32+) in Cloudflare **Settings → Variables and Secrets** and redeploy.
- **Database connection error on first load:** Confirm `DATABASE_URL` uses Neon's **Pooled** hostname (`-pooler...neon.tech`) and includes `?sslmode=require`.
- **Want to switch to Cloudflare R2 (10 GB/mo free) later:** Cloudflare requires a payment method on file to create an R2 bucket. Create `multimega-media`, uncomment `[[r2_buckets]]` in `wrangler.toml`, set `STORAGE_PROVIDER = "r2"`, redeploy, and run `npm run media:migrate -- --from=postgres --to=r2`.
- **Custom domain shows 404 on `/admin` refresh:** Ensure `[assets]` in `wrangler.toml` keeps `not_found_handling = "single-page-application"` and `run_worker_first = ["/api/*", "/media/*"]`.
