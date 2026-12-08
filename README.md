# GROWTH A — Management System (نظام إدارة الأعمال)

Internal enterprise business management platform built exclusively for **GROWTH A — Business Development & Marketing Agency**.

- **Primary Interface Language & Direction**: Arabic (`ar-EG`, RTL)
- **Timezone**: `Africa/Cairo`
- **Brand Identity**: Official GROWTH A Brand Identity (`#0F3E2E` Primary Green, `#F8F6F0` Warm White, `#151515` Charcoal Black, `#D4AF57` Gold)
- **Single Backend & Source of Truth**: Supabase (PostgreSQL + Auth + Private Storage + Edge Functions + Row Level Security)

---

## 1. Architecture Overview

| Layer | Technology |
|---|---|
| Frontend & SSR | Next.js 16 (App Router), React 19, TypeScript 6 |
| Styling & UI | Tailwind CSS v4, custom GROWTH A RTL UI primitives, Lucide Icons, self-hosted `Cairo` font |
| Authentication | Supabase Auth (`@supabase/ssr` cookie-backed server sessions, invite & password-setup flows) |
| Database & Authorization | PostgreSQL with 100% Row Level Security (RLS) + vetted `SECURITY DEFINER` transactional RPCs |
| File Storage | 4 Private Supabase Storage buckets (`profile-images`, `task-attachments`, `task-deliverables`, `daily-reports`) with MIME/size validation & signed download URLs |
| Scheduled Jobs | PostgreSQL `pg_cron` (`run_scheduled_jobs()`) + Supabase Edge Function `supabase/functions/scheduled-jobs` |
| Automated Testing | Vitest + in-process PostgreSQL (`@electric-sql/pglite`) executing all real SQL migrations against multi-role test identities |

### Directory Structure

```text
GROWTH-A-MANAGEMENT/
├── src/
│   ├── app/
│   │   ├── (dashboard)/          # Protected Arabic RTL application routes
│   │   │   ├── page.tsx          # Role-tailored dashboards (Super Admin, Management, PM, Employee)
│   │   │   ├── attendance/       # Geolocation check-in/out, daily company sheet, exceptions & corrections
│   │   │   ├── clients/          # Client directory, search/filter, archive, project history
│   │   │   ├── projects/         # Project portfolio, team assignment, progress, deliverables & logs
│   │   │   ├── tasks/            # Kanban & List views, employee/project filters, submissions & reviews
│   │   │   ├── reports/          # Daily activity reports, draft/submit/review/revision history
│   │   │   ├── team/             # Team directory, secure user invitations, role assignment, activation
│   │   │   ├── notifications/    # In-app notification center with unread badge & mark-as-read
│   │   │   ├── settings/         # Flexible work schedules, holidays, leaves, permission matrix, audit log
│   │   │   └── profile/          # Self-profile editor, private avatar upload, password update
│   │   ├── auth/callback/        # PKCE & OTP invitation/recovery exchange endpoint
│   │   ├── auth/reset-password/  # Secure password setup page
│   │   ├── login/                # Login & password recovery UI
│   │   └── setup/                # Environment verification screen prior to Supabase connection
│   ├── components/               # Modular RTL components & official GROWTH A vector logo
│   ├── lib/
│   │   ├── actions/              # Server-validated Server Actions (Zod + server-side auth guards)
│   │   ├── supabase/             # Browser, Server, Middleware, and server-only Admin clients
│   │   └── ...                   # Types, Arabic labels, Africa/Cairo helpers, error translator
│   └── proxy.ts                  # Next.js 16 request proxy refreshing Supabase auth cookies
├── supabase/
│   ├── migrations/               # 5 ordered PostgreSQL migrations (schema, helpers, RLS, RPCs, storage)
│   ├── full_migration_bundle.sql # Auto-generated combined SQL bundle
│   └── functions/scheduled-jobs/ # Edge Function for overdue task & daily report reminders
├── scripts/
│   ├── bundle-migrations.mjs     # Builds full_migration_bundle.sql
│   └── provision-super-admin.mjs # Securely invites mostafaelshorbagyofficial@gmail.com (no hardcoded password)
└── tests/
    ├── unit/core.test.ts         # Unit tests (upload limits, Cairo timezone, sanitization)
    ├── db/security.test.ts       # 63 PostgreSQL RLS & workflow security tests on real migrations
    └── live/supabase-live.test.ts# Non-destructive E2E verification suite for connected Supabase
```

---

## 2. Local Setup & Verification

1. **Install dependencies**:
   ```bash
   npm install --legacy-peer-deps
   ```
2. **Configure environment variables**:
   Copy `.env.example` to `.env.local` and supply your Supabase project credentials:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
   SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   ```
3. **Apply database migrations**:
   Execute `supabase/migrations/*.sql` (or `supabase/full_migration_bundle.sql`) against your Supabase PostgreSQL database.
4. **Provision the initial Super Admin (`mostafaelshorbagyofficial@gmail.com`)**:
   ```bash
   npm run provision:super-admin
   ```
5. **Run verification checks**:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```
6. **Start development server**:
   ```bash
   npm run dev
   ```

---

## 3. Documentation Index

- [DEVELOPMENT_LOG.md](file:///c:/Users/hp/Downloads/GROWTH-A-MANAGEMENT/DEVELOPMENT_LOG.md) — Chronological engineering log, test results, and pending cloud approvals.
- [DATABASE_SCHEMA.md](file:///c:/Users/hp/Downloads/GROWTH-A-MANAGEMENT/DATABASE_SCHEMA.md) — Complete normalized PostgreSQL schema, relationships, indexes, and RPC catalog.
- [SECURITY.md](file:///c:/Users/hp/Downloads/GROWTH-A-MANAGEMENT/SECURITY.md) — RLS matrix, privilege escalation defenses, storage policies, and security checklist.
- [DEPLOYMENT.md](file:///c:/Users/hp/Downloads/GROWTH-A-MANAGEMENT/DEPLOYMENT.md) — Step-by-step production deployment guide for Supabase, GitHub, and Vercel.
- [USER_GUIDE_AR.md](file:///c:/Users/hp/Downloads/GROWTH-A-MANAGEMENT/USER_GUIDE_AR.md) — دليل المستخدم الكامل باللغة العربية.
- [ADMIN_GUIDE_AR.md](file:///c:/Users/hp/Downloads/GROWTH-A-MANAGEMENT/ADMIN_GUIDE_AR.md) — دليل المدير العام والإدارة باللغة العربية.
- [TEST_REPORT.md](file:///c:/Users/hp/Downloads/GROWTH-A-MANAGEMENT/TEST_REPORT.md) — Automated unit, database RLS, TypeScript, ESLint, and production build test report.
