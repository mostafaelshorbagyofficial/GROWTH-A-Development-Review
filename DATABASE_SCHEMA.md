# DATABASE SCHEMA — GROWTH A Management System

All tables live in `public`, use `uuid` primary keys (`gen_random_uuid()`), `timestamptz` UTC timestamps (evaluated in `Africa/Cairo` for business day boundaries), strict foreign keys, check constraints, and **Row Level Security enabled on 100% of tables**.

---

## Entity Relationship Diagram

```mermaid
erDiagram
    profiles ||--o{ user_roles : has
    roles ||--o{ user_roles : assigned_to
    roles ||--o{ role_permissions : grants
    permissions ||--o{ role_permissions : included_in

    clients ||--o{ projects : owns
    profiles ||--o{ projects : manages
    projects ||--o{ project_members : includes
    profiles ||--o{ project_members : participates

    projects ||--o{ tasks : contains
    clients ||--o{ tasks : relates_to
    tasks ||--o{ task_assignees : assigned_to
    profiles ||--o{ task_assignees : works_on
    tasks ||--o{ task_comments : has
    tasks ||--o{ task_submissions : receives
    tasks ||--o{ attachments : stores

    work_schedules ||--o{ employee_schedules : assigned_via
    profiles ||--o{ employee_schedules : follows
    profiles ||--o{ employee_leaves : takes
    profiles ||--o{ attendance : logs
    attendance ||--o{ attendance_exceptions : has

    profiles ||--o{ daily_reports : submits
    daily_reports ||--o{ daily_report_attachments : attaches
    daily_reports ||--o{ daily_report_reviews : audited_by

    profiles ||--o{ notifications : receives
    profiles ||--o{ activity_logs : performs
```

---

## Table Catalog

| # | Table | Purpose | Key Constraints & Indexes |
|---|---|---|---|
| 1 | `roles` | System & custom roles (`super_admin`, `management`, `project_manager`, `photographer_videographer`, `video_editor`, `designer`, `content_creator`) | `UNIQUE (key)` |
| 2 | `permissions` | 21 granular capability keys (`users.view`, `tasks.review`, `attendance.correct`, etc.) | `UNIQUE (key)` |
| 3 | `role_permissions` | Many-to-many role ↔ permission mapping configurable by Super Admin | `PK (role_id, permission_id)` |
| 4 | `profiles` | Employee profiles linked 1:1 to `auth.users` | `PK (id -> auth.users)`, `UNIQUE (lower(email))` |
| 5 | `user_roles` | Assigned roles per employee | `PK (user_id, role_id)` |
| 6 | `app_settings` | System configuration (`company`, `notifications`, protected `bootstrap_super_admin_email`) | `PK (key)` |
| 7 | `clients` | Agency clients (`lead`, `active`, `inactive`, `archived`) | Indexes on `status`, `lower(name)` |
| 8 | `projects` | Client & internal projects with status, priority, deadline, auto-computed `progress` (0–100) | Check `deadline >= start_date`; indexes on `client_id`, `manager_id`, `status` |
| 9 | `project_members` | Authorized team members per project | `PK (project_id, user_id)` |
| 10 | `tasks` | Project or general tasks (`todo`, `in_progress`, `under_review`, `revision_required`, `completed`, `cancelled`) | Partial index on active `deadline` |
| 11 | `task_assignees` | Employees assigned to a task | `PK (task_id, user_id)` |
| 12 | `task_comments` | Discussion thread per task | Index `(task_id, created_at)` |
| 13 | `task_submissions` | Task completion deliverables (`pending`, `approved`, `revision_required`) | Index `(task_id, created_at desc)` |
| 14 | `attachments` | Metadata for private files in `task-attachments` and `task-deliverables` | `UNIQUE (storage_path)` |
| 15 | `work_schedules` | Flexible working days (`0..6`), start/end times, grace minutes, report deadlines | Partial unique index ensuring single `is_default = true` |
| 16 | `employee_schedules` | Effective-dated individual employee schedule overrides | `UNIQUE (user_id, effective_from)` |
| 17 | `holidays` | Official company holidays | `UNIQUE (holiday_date)` |
| 18 | `employee_leaves` | Approved leave ranges (`annual`, `sick`, `unpaid`, `other`) | Check `end_date >= start_date` |
| 19 | `attendance` | Daily check-in/out server timestamps, geolocation coordinates, accuracy, status & lateness | `UNIQUE (user_id, work_date)`, check `check_out_at >= check_in_at` |
| 20 | `attendance_exceptions` | Geolocation denial / missed punch exception requests & review state | Indexes on `(user_id, work_date)`, `status` |
| 21 | `daily_reports` | Daily employee activity report (accomplished, incomplete, blockers, tomorrow_plan, links) | `UNIQUE (user_id, report_date)` |
| 22 | `daily_report_attachments` | Private files uploaded to `daily-reports` bucket | `UNIQUE (storage_path)` |
| 23 | `daily_report_reviews` | Immutable submission, revision request, and approval history per daily report | Index `(report_id, created_at)` |
| 24 | `notifications` | In-app notification inbox with `read_at` | Partial index on unread `read_at is null` |
| 25 | `activity_logs` | Immutable audit trail of sensitive user, role, permission, attendance, project, task, and report actions | Append-only (`INSERT/UPDATE/DELETE` revoked from `authenticated`) |

---

## Transactional Server-Side RPCs

- `attendance_check_in(p_lat, p_lng, p_accuracy, p_location_status, p_reason)`: Uses server `now()` in `Africa/Cairo`, prevents duplicates, computes lateness against the employee's active schedule, downgrades missing coordinates so unverified locations are never falsified, and opens an `attendance_exceptions` record when location is denied/unavailable.
- `attendance_check_out(...)`: Enforces check-in prerequisite, prevents duplicate check-outs, records server timestamp & coordinates.
- `attendance_correct(p_user, p_date, p_check_in, p_check_out, p_reason)`: Requires `attendance.correct`, blocks self-correction for non-Super-Admins, recalculates lateness, logs `before` and `after` values in `activity_logs`, and notifies the employee.
- `submit_task(...)` & `review_task_submission(...)`: Enforces assignee ownership on submission and `tasks.review` + project scope on review, blocks self-review, updates task completion & project progress percentage atomically, and dispatches notifications.
- `review_daily_report(...)`: Enforces `reports.review` / `reports.approve` and manager scope, blocks self-approval, records `daily_report_reviews` history, and notifies the author.
- `dashboard_stats()`: `SECURITY INVOKER` aggregate returning live, RLS-scoped KPIs without any hardcoded numbers.
