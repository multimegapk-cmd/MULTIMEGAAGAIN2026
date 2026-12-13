# MULTI MEGA — Final Cloudflare Deployment & Free-Tier Checklist

Follow these steps to deploy **MULTI MEGA** for **$0/month** on Cloudflare Workers + Neon PostgreSQL — with **zero credit card required** by default (and an optional Cloudflare R2 upgrade path).

> **Deploying strictly from an iPhone browser?** See [`IPHONE-DEPLOYMENT-GUIDE.md`](./IPHONE-DEPLOYMENT-GUIDE.md).

---

## 1. Free-Tier Allowance & Card Requirements

| Service | Free Allowance | Commercial Store Permitted? | Card Required? | Default Status |
| :--- | :--- | :--- | :--- | :--- |
| **Cloudflare Workers Free** | Unlimited static views (`dist/`); **100,000** Worker `/api/*` + `/media/*` requests/day; **10 ms** CPU/req; **3 MB** gzipped script | **Yes** | **No** | **Enabled** |
| **Neon PostgreSQL Free** | **1 GB** storage; **100 CU-hours/mo** compute; **5 GB/mo** egress; scales to zero after 5 min idle | **Yes** | **No** | **Enabled (data + media)** |
| **Cloudflare R2 Free Tier** | **10 GB/mo** storage; **1M** Class A writes/mo; **10M** Class B reads/mo; **$0 egress** | **Yes** | **YES** | **Commented out** *(upgrade anytime)* |

---

## 2. Step-by-Step Deployment Checklist

### Step A — Neon PostgreSQL Free Setup (No Card)
- [ ] Sign up / log in at [neon.tech](https://neon.tech) and create a project (e.g., `multi-mega-store`).
- [ ] Open **Connection Details**, toggle **Pooled connection** ON, and copy the `postgresql://...?sslmode=require` URL.
- [ ] *(No CLI needed for production)*: Schema migrations (`001_initial`, `002_auth_rate_limits`) and initial storefront seeding run **automatically** on the first request to your live Worker.

### Step B — Push to GitHub & Connect Cloudflare Workers Builds
- [ ] Upload the contents of `MULTI-MEGA-CLOUDFLARE-PRODUCTION/` to the root of a GitHub repository (private or public). Never commit `.env` or `.dev.vars`.
- [ ] In Cloudflare Dashboard → **Workers & Pages → Create → Workers → Continue with GitHub**, select your repository and configure:
  - **Build command:** `npm run build`
  - **Deploy command:** `npx wrangler deploy`
- [ ] *(For public template repos, you can alternatively use the `Deploy to Cloudflare` button URL: `https://deploy.workers.cloudflare.com/?url=https://github.com/YOUR_USERNAME/YOUR_REPO`.)*

### Step C — Configure Encrypted Secrets in Cloudflare Dashboard
- [ ] Open your Worker → **Settings → Variables and Secrets** and add **Secret** variables:
  - `DATABASE_URL` → your Neon **Pooled** PostgreSQL connection string (`?sslmode=require`)
  - `SESSION_SECRET` → your private random secret (32–64+ characters)
- [ ] Save and deploy (or retry deployment if secrets were added after the initial build).

### Step D — Verify Live Endpoints Before Connecting Domain
- [ ] Visit `https://<your-worker>.workers.dev/api/health` → confirms `{"ok":true,"status":"healthy"}`.
- [ ] Visit `/` → homepage loads with MULTI MEGA branding.
- [ ] Visit `/admin` → create your first administrator account (or restore your JSON backup in **Backup & Restore**).

### Step E — Connect Your Custom Domain
- [ ] In Cloudflare Dashboard → **Workers & Pages → `multi-mega-store` → Settings → Domains & Routes**.
- [ ] Tap **+ Add → Custom Domain**, enter your domain (e.g., `multimega.pk` and `www.multimega.pk`).
- [ ] Point your domain's nameservers to Cloudflare; HTTPS SSL provisions automatically.

### Step F — Optional Later Upgrade to Cloudflare R2 (10 GB Free, Card Required)
- [ ] Only if your image catalog outgrows Neon's 1 GB free DB and you add a card in Cloudflare Billing:
  - Create R2 bucket `multimega-media`.
  - Uncomment `[[r2_buckets]]` in `wrangler.toml` and set `STORAGE_PROVIDER = "r2"`.
  - Redeploy and optionally migrate existing images with `npm run media:migrate -- --from=postgres --to=r2`.

### Step G — Final Post-Deploy Smoke Check
- [ ] Upload a test product image inside `/admin` and verify it displays at `/media/<uuid>.<ext>`.
- [ ] Refresh `/admin` and `/` to confirm persistent Neon PostgreSQL storage.
- [ ] Submit a test order + WhatsApp order link and verify `/track-order`.
- [ ] Download a JSON backup in `/admin` → **Backup & Restore** and save it safely.
