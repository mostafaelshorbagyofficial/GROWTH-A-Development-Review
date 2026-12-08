# SECURITY ARCHITECTURE & CHECKLIST — GROWTH A

Security in GROWTH A is enforced at the **PostgreSQL Row Level Security (RLS)**, **column-guard trigger**, **Storage policy**, and **server-only action** layers. Frontend visibility is never treated as a security boundary.

---

## 1. Key Security Controls

1. **Zero Unauthenticated Access**:
   - `REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;`
   - `REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM public, anon;`
   - Every Next.js route outside `/login`, `/auth/callback`, `/auth/reset-password`, and `/setup` is protected by `src/proxy.ts` and server-side `requireSession()`.

2. **Secret & Service-Role Isolation**:
   - `SUPABASE_SERVICE_ROLE_KEY` is read exclusively in `src/lib/env.server.ts` and `src/lib/supabase/admin.ts`, both guarded by `import "server-only"` so Next.js fails the build if any client component ever imports them.
   - No `.env` or secret values are committed to Git (`.gitignore` blocks `.env*`).

3. **Super Admin Bootstrap & Anti-Escalation**:
   - `mostafaelshorbagyofficial@gmail.com` is provisioned via Supabase Auth invitation / one-time password recovery link (`scripts/provision-super-admin.mjs`). **No password is ever hardcoded.**
   - `handle_new_user()` grants `super_admin` only once when no Super Admin exists yet and `lower(new.email)` matches `bootstrap_super_admin_email`.
   - `bootstrap_super_admin_email` is hidden from `app_settings` SELECT/UPDATE policies.
   - `can_assign_role()` prevents non-Super-Admins from assigning `super_admin` or `management`, prevents users from modifying their own roles, and prevents non-Super-Admins from editing or deactivating a Super Admin profile.
   - `user_roles_audit` trigger blocks deleting the last remaining `super_admin`.

4. **Column-Level Tamper Prevention**:
   - `profiles_guard`: Blocks ordinary users from changing `is_active`, `job_title`, `email`, or `id`, and blocks self-deactivation.
   - `daily_reports_guard`: Strips client-supplied `reviewed_by`, `reviewed_at`, `review_comment`, stamps server `submitted_at`, and locks reports once submitted unless returned to `revision_required`.
   - Direct `INSERT/UPDATE/DELETE` on `attendance`, `task_submissions`, `daily_report_reviews`, `notifications`, `permissions`, and `activity_logs` are revoked from `authenticated`; mutations must pass through vetted `SECURITY DEFINER` RPCs using `auth.uid()` and server `now()`.

5. **Project Manager & Employee Scope Isolation**:
   - Employees only see projects they are members of, tasks assigned to them, clients tied to their projects, their own attendance, their own daily reports, and their own notifications.
   - Project Managers can only edit projects where `manager_id = auth.uid()`, assign tasks only to members of their project, and review reports/submissions only for their authorized team.

6. **Private Storage Buckets & Signed URLs**:
   - All 4 buckets (`profile-images`, `task-attachments`, `task-deliverables`, `daily-reports`) have `public = false`, strict `file_size_limit`, and explicit `allowed_mime_types` (blocking `.exe`, HTML/script uploads, etc.).
   - `storage.objects` policies validate folder ownership (`auth.uid()`) or `can_view_task()` / `can_view_project()` / `can_view_user_reports()`.
   - Downloads use short-lived (15-minute) signed URLs.

7. **Geolocation Privacy & Honesty**:
   - Browser geolocation is requested via `navigator.geolocation.getCurrentPosition` **only** when the employee explicitly clicks Check-In or Check-Out (never `watchPosition` or background tracking).
   - If permission is denied or coordinates are missing, the server RPC forces `check_in_lat/lng = NULL` and records `denied` or `unavailable` with an exception request — never fabricating a verified location.
   - UI explicitly discloses that browser geolocation alone cannot cryptographically prevent client-side GPS spoofing.

---

## 2. Release Security Checklist

- [x] Unauthenticated (`anon`) table & RPC access blocked and verified by automated test.
- [x] Cross-employee access to attendance, tasks, daily reports, and notifications blocked and tested.
- [x] Self-role assignment and `Management -> Super Admin` privilege escalation blocked at DB level.
- [x] Project Manager cross-project mutation and out-of-project task assignment blocked and tested.
- [x] Direct client tampering with `attendance` timestamps or `activity_logs` blocked and tested.
- [x] Deactivated users (`is_active = false`) immediately lose all RLS permissions and RPC execution rights.
- [x] All 4 storage buckets configured as private with MIME & size enforcement and RLS tested.
- [x] `SUPABASE_SERVICE_ROLE_KEY` isolated with `server-only`; zero secrets in client bundle.
- [x] HTTP security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) configured in `next.config.ts`.
