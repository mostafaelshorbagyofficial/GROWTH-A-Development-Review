-- =====================================================================
-- GROWTH A Management System — Core schema
-- Timezone: Africa/Cairo. All timestamps stored as timestamptz (UTC).
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- Enumerations
-- ---------------------------------------------------------------------
create type public.client_status as enum ('lead', 'active', 'inactive', 'archived');
create type public.project_status as enum ('planning', 'active', 'on_hold', 'completed', 'cancelled');
create type public.priority_level as enum ('low', 'medium', 'high', 'urgent');
create type public.task_status as enum ('todo', 'in_progress', 'under_review', 'revision_required', 'completed', 'cancelled');
create type public.submission_status as enum ('pending', 'approved', 'revision_required');
create type public.report_status as enum ('draft', 'submitted', 'under_review', 'approved', 'revision_required');
create type public.location_status as enum ('verified', 'denied', 'unavailable');
create type public.request_status as enum ('pending', 'approved', 'rejected');
create type public.exception_type as enum ('location_denied', 'missed_check_in', 'missed_check_out', 'other');
create type public.leave_type as enum ('annual', 'sick', 'unpaid', 'other');

-- ---------------------------------------------------------------------
-- Generic updated_at trigger
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Identity & access control
-- ---------------------------------------------------------------------
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z_]+$'),
  name_ar text not null,
  description text,
  is_system boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z_]+\.[a-z_]+$'),
  name_ar text not null,
  category text not null,
  created_at timestamptz not null default now()
);

create table public.role_permissions (
  role_id uuid not null references public.roles (id) on delete cascade,
  permission_id uuid not null references public.permissions (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (role_id, permission_id)
);
create index role_permissions_permission_idx on public.role_permissions (permission_id);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null,
  phone text,
  job_title text,
  avatar_path text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_email_key on public.profiles (lower(email));
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.user_roles (
  user_id uuid not null references public.profiles (id) on delete cascade,
  role_id uuid not null references public.roles (id) on delete restrict,
  assigned_by uuid references public.profiles (id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (user_id, role_id)
);
create index user_roles_role_idx on public.user_roles (role_id);

-- ---------------------------------------------------------------------
-- Application settings (key/value, admin managed)
-- ---------------------------------------------------------------------
create table public.app_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Clients, projects
-- ---------------------------------------------------------------------
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  company text,
  contact_person text,
  phone text,
  email text,
  industry text,
  status public.client_status not null default 'active',
  notes text,
  archived_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index clients_status_idx on public.clients (status);
create index clients_name_idx on public.clients (lower(name));
create trigger clients_updated_at before update on public.clients
  for each row execute function public.set_updated_at();

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  description text,
  client_id uuid references public.clients (id) on delete set null,
  manager_id uuid references public.profiles (id) on delete set null,
  start_date date,
  deadline date,
  priority public.priority_level not null default 'medium',
  status public.project_status not null default 'planning',
  progress smallint not null default 0 check (progress between 0 and 100),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_dates_chk check (deadline is null or start_date is null or deadline >= start_date)
);
create index projects_client_idx on public.projects (client_id);
create index projects_manager_idx on public.projects (manager_id);
create index projects_status_idx on public.projects (status);
create trigger projects_updated_at before update on public.projects
  for each row execute function public.set_updated_at();

create table public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role_in_project text,
  added_by uuid references public.profiles (id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index project_members_user_idx on public.project_members (user_id);

-- ---------------------------------------------------------------------
-- Tasks
-- ---------------------------------------------------------------------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  description text,
  project_id uuid references public.projects (id) on delete cascade,
  client_id uuid references public.clients (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  priority public.priority_level not null default 'medium',
  status public.task_status not null default 'todo',
  start_date date,
  deadline timestamptz,
  deliverable_links text[] not null default '{}',
  completed_at timestamptz,
  overdue_notified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_project_idx on public.tasks (project_id);
create index tasks_client_idx on public.tasks (client_id);
create index tasks_status_idx on public.tasks (status);
create index tasks_deadline_idx on public.tasks (deadline) where status not in ('completed', 'cancelled');
create trigger tasks_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();

create table public.task_assignees (
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  assigned_by uuid references public.profiles (id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (task_id, user_id)
);
create index task_assignees_user_idx on public.task_assignees (user_id);

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index task_comments_task_idx on public.task_comments (task_id, created_at);

create table public.task_submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  submitted_by uuid not null references public.profiles (id) on delete cascade,
  work_completed text not null check (length(trim(work_completed)) > 0),
  deliverable_description text,
  links text[] not null default '{}',
  notes text,
  status public.submission_status not null default 'pending',
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_comment text,
  created_at timestamptz not null default now()
);
create index task_submissions_task_idx on public.task_submissions (task_id, created_at desc);
create index task_submissions_status_idx on public.task_submissions (status);

-- Files attached to projects, tasks and task submissions (metadata only;
-- binary content lives in private Supabase Storage buckets).
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  bucket text not null check (bucket in ('task-attachments', 'task-deliverables')),
  storage_path text not null unique,
  project_id uuid references public.projects (id) on delete cascade,
  task_id uuid references public.tasks (id) on delete cascade,
  submission_id uuid references public.task_submissions (id) on delete cascade,
  file_name text not null,
  mime_type text,
  size_bytes bigint check (size_bytes >= 0),
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint attachments_owner_chk check (project_id is not null or task_id is not null)
);
create index attachments_project_idx on public.attachments (project_id);
create index attachments_task_idx on public.attachments (task_id);
create index attachments_submission_idx on public.attachments (submission_id);

-- ---------------------------------------------------------------------
-- Schedules, holidays, leave
-- ---------------------------------------------------------------------
create table public.work_schedules (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  -- 0 = Sunday … 6 = Saturday (PostgreSQL extract(dow))
  working_days smallint[] not null default '{0,1,2,3,4}',
  start_time time not null default '09:00',
  end_time time not null default '17:00',
  grace_minutes smallint not null default 15 check (grace_minutes between 0 and 240),
  requires_attendance boolean not null default true,
  requires_daily_report boolean not null default true,
  report_deadline time not null default '23:59',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint work_schedules_days_chk check (working_days <@ '{0,1,2,3,4,5,6}'::smallint[])
);
create unique index work_schedules_single_default on public.work_schedules (is_default) where is_default;
create trigger work_schedules_updated_at before update on public.work_schedules
  for each row execute function public.set_updated_at();

create table public.employee_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  schedule_id uuid not null references public.work_schedules (id) on delete cascade,
  effective_from date not null default current_date,
  effective_to date,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint employee_schedules_range_chk check (effective_to is null or effective_to >= effective_from),
  unique (user_id, effective_from)
);
create index employee_schedules_user_idx on public.employee_schedules (user_id, effective_from desc);

create table public.holidays (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  holiday_date date not null unique,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.employee_leaves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  start_date date not null,
  end_date date not null,
  leave_type public.leave_type not null default 'annual',
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint employee_leaves_range_chk check (end_date >= start_date)
);
create index employee_leaves_user_idx on public.employee_leaves (user_id, start_date);

-- ---------------------------------------------------------------------
-- Attendance
-- ---------------------------------------------------------------------
create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  work_date date not null,
  check_in_at timestamptz,
  check_in_lat double precision check (check_in_lat between -90 and 90),
  check_in_lng double precision check (check_in_lng between -180 and 180),
  check_in_accuracy double precision,
  check_in_location_status public.location_status,
  check_out_at timestamptz,
  check_out_lat double precision check (check_out_lat between -90 and 90),
  check_out_lng double precision check (check_out_lng between -180 and 180),
  check_out_accuracy double precision,
  check_out_location_status public.location_status,
  is_late boolean not null default false,
  late_minutes integer not null default 0,
  is_corrected boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, work_date),
  constraint attendance_checkout_after_checkin check (check_out_at is null or (check_in_at is not null and check_out_at >= check_in_at))
);
create index attendance_date_idx on public.attendance (work_date);
create trigger attendance_updated_at before update on public.attendance
  for each row execute function public.set_updated_at();

create table public.attendance_exceptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  attendance_id uuid references public.attendance (id) on delete cascade,
  work_date date not null,
  exception_type public.exception_type not null,
  reason text not null check (length(trim(reason)) > 0),
  status public.request_status not null default 'pending',
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now()
);
create index attendance_exceptions_user_idx on public.attendance_exceptions (user_id, work_date desc);
create index attendance_exceptions_status_idx on public.attendance_exceptions (status);

-- ---------------------------------------------------------------------
-- Daily reports
-- ---------------------------------------------------------------------
create table public.daily_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  report_date date not null,
  accomplished text not null default '',
  incomplete text not null default '',
  blockers text not null default '',
  tomorrow_plan text not null default '',
  links text[] not null default '{}',
  status public.report_status not null default 'draft',
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  review_comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, report_date)
);
create index daily_reports_date_idx on public.daily_reports (report_date);
create index daily_reports_status_idx on public.daily_reports (status);
create trigger daily_reports_updated_at before update on public.daily_reports
  for each row execute function public.set_updated_at();

create table public.daily_report_attachments (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.daily_reports (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text,
  size_bytes bigint check (size_bytes >= 0),
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index daily_report_attachments_report_idx on public.daily_report_attachments (report_id);

create table public.daily_report_reviews (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.daily_reports (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null check (action in ('submitted', 'under_review', 'approved', 'revision_required')),
  comment text,
  created_at timestamptz not null default now()
);
create index daily_report_reviews_report_idx on public.daily_report_reviews (report_id, created_at);

-- ---------------------------------------------------------------------
-- Notifications & audit
-- ---------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index activity_logs_entity_idx on public.activity_logs (entity_type, entity_id, created_at desc);
create index activity_logs_actor_idx on public.activity_logs (actor_id, created_at desc);
create index activity_logs_created_idx on public.activity_logs (created_at desc);
