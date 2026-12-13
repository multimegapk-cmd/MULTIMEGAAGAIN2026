# MULTI MEGA — Complete iPhone Browser Deployment Guide ($0 / No Credit Card)

Deploy your full **MULTI MEGA** e-commerce store (`Shop Smart • Live Better.`), `/admin` dashboard, Neon PostgreSQL database, and permanent image uploads to **Cloudflare Workers** directly from your **iPhone Safari / Chrome browser** — with **$0 monthly hosting cost** and **no credit card required**.

---

## What Changed for Zero-Card One-Click Deployment

- **Zero Credit Card Needed:** Cloudflare R2 requires a payment card on file before creating a bucket. To prevent Git builds from failing or asking for a card, `wrangler.toml` is pre-configured with `STORAGE_PROVIDER = "postgres"` and `[[r2_buckets]]` commented out. Your admin image uploads are validated (PNG, JPG, WEBP, GIF, ICO up to 5 MB) and stored permanently in **Neon PostgreSQL (`media_assets`)** within Neon's **1 GB Free** storage tier — served cleanly at `/media/<uuid>.<ext>`.
- **Zero Terminal / Zero `npm run db:migrate` Required:** Your Worker automatically creates all PostgreSQL tables (`001_initial` and `002_auth_rate_limits`) and seeds initial store settings, categories, hero slides, banners, and policy pages on the **very first page load**.
- **Full Preservation:** Your exact MULTI MEGA design (`#FF4D27` / `#141A2A`), storefront, search/filters, WhatsApp ordering, `/track-order`, and full `/admin` dashboard run intact under one Worker deployment.

---

## Step 1 — Set Up Neon PostgreSQL Free (No Card Required)

1. Open Safari on your iPhone and go to **[neon.tech](https://neon.tech)**.
2. Tap **Sign Up** (you can sign in quickly with Google or GitHub — no credit card asked).
3. Tap **Create Project**:
   - **Project name:** `multi-mega-store`
   - **Postgres version:** keep default (16 or 17)
   - **Region:** pick the region closest to your customers (e.g., Europe Frankfurt / Singapore / US East)
4. Once created, open **Dashboard → Connection Details** (or tap **Connect**):
   - Turn **Connection pooling (`Pooled connection`)** **ON** (the URL hostname must contain `-pooler`, e.g., `ep-xxxxx-pooler...neon.tech`).
   - Copy the full connection string. It looks like:
     ```text
     postgresql://neondb_owner:PASSWORD@ep-xxxxx-pooler.region.aws.neon.tech/neondb?sslmode=require
     ```
5. Save this string temporarily in iPhone **Notes** — you will paste it into Cloudflare in Step 4.

> **Important:** Never commit your `DATABASE_URL` into GitHub files. Only paste it into Cloudflare's encrypted Secrets panel.

---

## Step 2 — Generate Your `SESSION_SECRET` on iPhone (Zero Terminal)

Cloudflare Workers requires a permanent secret (minimum 16 characters, recommended 32–64 characters) to sign `/admin` login tokens securely.

On your iPhone:
1. Open the built-in iPhone **Passwords** app (or iOS Keychain Strong Password generator) **OR** combine 4+ unrelated random words/numbers/symbols into a strong unique string of at least **40 characters** (example format only — make your own private string):
   `mmProd9xK4pL2vQ8wR7zN5mB3cT6yH1jF9dS2a`
2. Save it privately in your iPhone Notes/Passwords alongside your `DATABASE_URL`. Do **not** share it or put it inside `wrangler.toml`.

---

## Step 3 — Put Your Project Into a Private GitHub Repository (From iPhone Safari)

Because Cloudflare Workers Git Builds pull directly from GitHub, your project files need to live in a GitHub repository (private repos work completely free!).

1. Go to **[github.com](https://github.com)** in Safari, sign in (or create a free account).
2. Tap **`+` → New repository**:
   - Name: `multi-mega-store`
   - Visibility: **Private** (recommended)
   - Check **"Add a README file"** so the repo initializes cleanly → tap **Create repository**.
3. **Upload the project files from your iPhone:**
   - **Recommended easiest iPhone method (GitHub Codespaces — free in Safari, no Mac/PC needed):**
     1. In your new GitHub repo, tap **`<> Code` → `Codespaces` tab → `Create codespace on main`** (free tier requires no card).
     2. In the browser editor that opens on iPhone, drag or upload `MULTI-MEGA-CLOUDFLARE-PRODUCTION.zip` (or extract inside the Files panel) into the workspace, run:
        ```bash
        unzip -o MULTI-MEGA-CLOUDFLARE-PRODUCTION.zip -d tmp_mm
        cp -a tmp_mm/MULTI-MEGA-CLOUDFLARE-PRODUCTION/. .
        rm -rf tmp_mm MULTI-MEGA-CLOUDFLARE-PRODUCTION.zip
        git add . && git commit -m "Deploy MULTI MEGA store" && git push
        ```
     3. Wait until `git push` completes cleanly. Confirm `wrangler.toml`, `package.json`, `cloudflare/worker.ts`, and `src/` sit at the **root** of your repository!
   - *(Alternative: On any computer or using the free iOS **Working Copy** Git app, place the unzipped contents of `MULTI-MEGA-CLOUDFLARE-PRODUCTION/` in the repo root and push to `main`.)*

> **Security check:** Never upload `.env` or `.dev.vars` to GitHub. Only `.env.example` and `.dev.vars.example` belong in the repo.

---

## Step 4 — One-Click / Git Deploy to Cloudflare Workers (From iPhone Safari)

### Option A — Deploy Directly via Cloudflare Dashboard (Recommended for Private Repos)

1. Open **[dash.cloudflare.com](https://dash.cloudflare.com)** on your iPhone and sign up / sign in (Free plan — no credit card required).
2. Open the left menu (`☰`) → **Compute (Workers) → Workers & Pages**.
3. Tap **Create application** (or **Create**) → **Workers** → **Continue with GitHub** (authorize GitHub access and select your `multi-mega-store` repo).
4. Set these exact **Build & Deploy** settings:
   - **Project / Worker name:** `multi-mega-store`
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
   - **Root directory:** `/` *(leave default if files are in repo root; if nested inside a subfolder, enter `MULTI-MEGA-CLOUDFLARE-PRODUCTION`)*
5. Before or right after the first build, go to your Worker's **Settings → Variables and Secrets** and add **2 Secret variables**:
   - Tap **`+ Add`**:
     - **Type:** `Secret`
     - **Variable name:** `DATABASE_URL`
     - **Value:** *(paste your Neon `-pooler` URL from Step 1)*
   - Tap **`+ Add`** again:
     - **Type:** `Secret`
     - **Variable name:** `SESSION_SECRET`
     - **Value:** *(paste your 40+ char secret from Step 2)*
   - Tap **Save and Deploy** (or **Deployments → Retry deployment** if you added secrets after the initial build).

### Option B — One-Click "Deploy to Cloudflare" Button (For Public Template Repos)

If your GitHub repository is **public**, open this URL in iPhone Safari (replacing `YOUR_USERNAME/YOUR_REPO`):

```text
https://deploy.workers.cloudflare.com/?url=https://github.com/YOUR_USERNAME/YOUR_REPO
```

Cloudflare's wizard will clone your repository, prompt you for `DATABASE_URL` and `SESSION_SECRET` (automatically read from `.dev.vars.example`), build `dist/`, and deploy your Worker automatically.

---

## Step 5 — Verify Live Site & Initialize Admin on iPhone

Once Cloudflare shows **Deployment succeeded** and gives you your `https://multi-mega-store.<your-subdomain>.workers.dev` URL:

1. **Test Backend + Database Health:**
   Open `https://multi-mega-store.<your-subdomain>.workers.dev/api/health`
   - You should see `{"ok":true,"status":"healthy"}`.
   - *(On the very first hit, the Worker automatically initializes your Neon tables and default storefront content in ~1–2 seconds!)*
2. **Test Public Storefront:**
   Open `/` — verify MULTI MEGA branding, navigation, categories, search, and cart drawer.
3. **Create Your Admin Account:**
   Open `/admin` — on first visit you will see **Initial Administrator Setup**:
   - Enter your owner email & password (min 8 characters) and tap **Create Administrator Account**.
   - Public setup locks permanently after the first admin is created.
4. **Restore Existing Data (Optional):**
   Inside `/admin` → **Backup & Restore**, upload your exported `.json` store backup right from iPhone Files (`Safe Merge` or `Full Replace`).
5. **Upload a Test Product & Image:**
   Inside `/admin` → **Products → Add Product**, upload a photo from your iPhone Photos library and confirm it saves and loads on the storefront at `/media/<uuid>.<ext>`.

---

## Step 6 — Connect Your Custom Domain (When Ready)

1. Open **Cloudflare Dashboard → Workers & Pages → `multi-mega-store` → Settings → Domains & Routes**.
2. Tap **+ Add → Custom Domain**.
3. Enter your domain (e.g., `multimega.pk` and `www.multimega.pk`).
4. Follow Cloudflare's nameserver prompt at your domain registrar — SSL/HTTPS activates automatically for **$0/month**.

---

## Free-Tier Limits & Optional Future Upgrades

| Component | Free Allowance | Notes |
| :--- | :--- | :--- |
| **Cloudflare Workers Free** | Unlimited static assets; **100,000** API/media Worker requests/day | No credit card needed |
| **Neon PostgreSQL Free** | **1 GB** storage, **100 CU-hours/mo**, auto-scales to zero when idle | Holds full store + hundreds of compressed product images |
| **Cloudflare R2 (Optional Upgrade)** | **10 GB/mo** object storage | Requires credit card on file; switch later anytime without changing URLs via `npm run media:migrate -- --from=postgres --to=r2` |

---

## Quick iPhone Troubleshooting

- **`/api/health` returns `Database connection string missing`:** Go to Cloudflare Worker **Settings → Variables and Secrets**, verify `DATABASE_URL` is saved as a Secret, and redeploy.
- **`/admin` says `SESSION_SECRET ... is required`:** Add `SESSION_SECRET` (minimum 16 characters, recommended 32+) in Cloudflare **Settings → Variables and Secrets** and redeploy.
- **Git Build fails with `Missing entry-point` or `package.json not found`:** Your repo put files inside an extra `MULTI-MEGA-CLOUDFLARE-PRODUCTION/` subfolder. Either move files to repo root or set **Root directory** in Cloudflare **Settings → Build** to `MULTI-MEGA-CLOUDFLARE-PRODUCTION`.
- **Order WhatsApp button opens wrong number:** Update **Store WhatsApp Number** in `/admin` → **Social & Contact** and tap **Save Settings**.
