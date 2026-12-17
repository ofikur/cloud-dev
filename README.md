# `cloud.ofikur.dev`

Telegram-backed web cloud (invite-only) built with **Next.js App Router**, **NextAuth**, **Supabase**, and a **Cloudflare Worker** upload/download bridge.

---

## Architecture Overview

- **`apps/web` (`cloud.ofikur.dev`)**: Next.js 14 App Router + Tailwind CSS + NextAuth (Google/GitHub) + Supabase (PostgreSQL metadata & private WebP thumbnail bucket).
- **`apps/bridge` (Cloudflare Worker)**: Receives up to `16 MiB` chunks via browser upload (`100 MB` Worker limit), encrypts with `AES-256-GCM`, stores via Telegram `sendDocument`, and streams decrypted byte-ranges (`Range` / `206 Partial Content`) on download.
- **`packages/shared`**: Shared constants, TypeScript types, HMAC-SHA256 Web Crypto token signing/verification, and multi-chunk HTTP Range planning.
- **`supabase/schema.sql`**: Complete PostgreSQL schema with `cloud_` table prefix (safe to run in an existing Supabase database without colliding with portfolio tables).

---

## Setup Guide

### 1. Telegram Bot & Storage Channel
1. Message `@BotFather` on Telegram and create a bot (`/newbot`) to get your `BOT_TOKEN`.
2. Create a **Private Channel** on Telegram (e.g. `Ofikur Cloud Vault`).
3. Add your bot as an **Administrator** of that Private Channel with permission to post and delete messages.
4. Forward one message from the channel to `@userinfobot` or call `https://api.telegram.org/bot<TOKEN>/getUpdates` after posting to obtain the channel ID (`-100...`).

### 2. Supabase Database & Storage Bucket
1. Open the Supabase SQL Editor (can be a dedicated project or your existing Supabase project).
2. Paste and execute [`supabase/schema.sql`](./supabase/schema.sql).
3. Copy `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.

### 3. Cloudflare Worker Bridge (No Cloudflare DNS Migration Needed!)
Even though `ofikur.dev` DNS is not on Cloudflare yet, Cloudflare Workers deploys immediately onto a free HTTPS `*.workers.dev` URL:

```bash
npm install
cd apps/bridge
npx wrangler login
npx wrangler secret put BRIDGE_SHARED_SECRET
npx wrangler secret put TELEGRAM_BOT_TOKENS    # e.g. ["123456:ABC..."]
npx wrangler secret put TELEGRAM_CHANNEL_IDS   # e.g. ["-1001234567890"]
npm run deploy
```

Note the deployed URL (e.g. `https://ofikur-cloud-bridge.<your-subdomain>.workers.dev`) and put it in `NEXT_PUBLIC_BRIDGE_URL` and `BRIDGE_INTERNAL_URL` for `apps/web`.
Later, if you move `ofikur.dev` DNS to Cloudflare, you can bind `gw.cloud.ofikur.dev` as a Custom Domain in the Worker settings with zero code changes.

### 4. Local Development
Copy `.env.example` values into:
- `apps/web/.env.local`
- `apps/bridge/.dev.vars`

Then run both services:

```bash
npm run dev:bridge
npm run dev:web
```

### 5. Vercel Deployment & Domain (`cloud.ofikur.dev`)
1. Import the repository into Vercel and set **Root Directory** to `apps/web`.
2. In **Settings → General**, enable **Include source files outside of the Root Directory** so `@ofikur-cloud/shared` is accessible.
3. In **Settings → Build & Development Settings**, set:
   - **Install Command:** `cd ../.. && npm install`
   - **Build Command:** `cd ../.. && npm run build:web`
4. Set all environment variables from `.env.example` in Vercel Project Settings (`NEXT_PUBLIC_BRIDGE_URL` and `BRIDGE_INTERNAL_URL` point to your deployed `*.workers.dev` URL).
5. Add domain `cloud.ofikur.dev` in Vercel and add the `CNAME` record (`cloud` -> target shown by Vercel) at your current DNS registrar.
6. Keep Supabase Free Tier active: schedule a lightweight ping every 3 days to `GET https://cloud.ofikur.dev/api/health`.
