# DEPLOYMENT GUIDE — GROWTH A Management System

This guide covers connecting the production **Supabase** project (`growth-a-management`), pushing to a private **GitHub** repository, and deploying to **Vercel** on the Free tier without incurring any unapproved charges.

---

## Step 1 — Create & Configure the Supabase Project

1. Sign in to [Supabase Dashboard](https://supabase.com/dashboard).
2. Create a new project (if `growth-a-management` does not already exist):
   - **Name**: `growth-a-management`
   - **Plan**: `Free` ($0/month)
   - **Region**: `eu-central-1` (Frankfurt) or `eu-west-1` — closest low-latency regions to Egypt (`Africa/Cairo`).
3. Apply the database schema, RLS policies, and private Storage buckets:
   - Open **SQL Editor** in Supabase Dashboard.
   - Paste and run the contents of [`supabase/full_migration_bundle.sql`](file:///c:/Users/hp/Downloads/GROWTH-A-MANAGEMENT/supabase/full_migration_bundle.sql) (or run `supabase db push` via Supabase CLI).
4. Copy your API keys from **Project Settings → API**:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` / `publishable` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (**server-only secret — never expose in client env vars**).

---

## Step 2 — Provision the Initial Super Admin

Create `.env.local` locally with the three keys above, then run:

```bash
npm run provision:super-admin
```

This securely invites **`mostafaelshorbagyofficial@gmail.com`** through Supabase Auth without any hardcoded password. The database trigger `on_auth_user_created` automatically assigns the `super_admin` role and records `super_admin.bootstrapped` in `activity_logs`.

---

## Step 3 — Push to a Private GitHub Repository

```bash
gh auth login
gh repo create growth-a-management --private --source=. --remote=origin --push
```
*(Or create a private repository named `growth-a-management` on GitHub and run `git remote add origin <url> && git push -u origin main`.)*

---

## Step 4 — Deploy to Vercel (Production HTTPS)

1. Import the private `growth-a-management` GitHub repository in [Vercel Dashboard](https://vercel.com/new) (Hobby / Free plan).
2. Add the following **Production Environment Variables** in Vercel:
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://<your-project-ref>.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = `<your-anon-key>`
   - `SUPABASE_SERVICE_ROLE_KEY` = `<your-service-role-key>` *(mark Sensitive / Encrypted)*
   - `NEXT_PUBLIC_SITE_URL` = `https://<your-vercel-domain>.vercel.app`
3. Click **Deploy**.

---

## Step 5 — Configure Supabase Production Auth Redirect URLs

In **Supabase Dashboard → Authentication → URL Configuration**:

- **Site URL**: `https://<your-vercel-domain>.vercel.app`
- **Redirect URLs**:
  - `https://<your-vercel-domain>.vercel.app/auth/callback`
  - `https://<your-vercel-domain>.vercel.app/auth/callback?**`
  - `https://<your-vercel-domain>.vercel.app/auth/reset-password`
  - `http://localhost:3000/auth/callback` (for local development)

---

## Step 6 — Post-Deployment Live Verification

Run the automated non-destructive live verification suite against the connected Supabase instance:

```bash
npm run test:live
```

Then open `https://<your-vercel-domain>.vercel.app`, accept the invitation email sent to `mostafaelshorbagyofficial@gmail.com`, set your password on `/auth/reset-password`, and verify the Super Admin console.
