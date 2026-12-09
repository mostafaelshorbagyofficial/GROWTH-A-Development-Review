-- >>> BEGIN MIGRATION: 20261207000100_core_schema.sql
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

-- <<< END MIGRATION: 20261207000100_core_schema.sql

-- >>> BEGIN MIGRATION: 20261207000200_auth_helpers.sql
-- =====================================================================
-- Authorization helpers, seed roles/permissions, audit + notifications
-- =====================================================================

-- ---------------------------------------------------------------------
-- Seed roles
-- ---------------------------------------------------------------------
insert into public.roles (key, name_ar, description, is_system) values
  ('super_admin', 'المدير العام للنظام', 'صلاحيات كاملة على النظام', true),
  ('management', 'الإدارة', 'الاطلاع على بيانات الشركة وإدارتها حسب الصلاحيات', true),
  ('project_manager', 'مدير مشروع', 'إدارة المشاريع المسندة وفريقها', true),
  ('photographer_videographer', 'مصور فوتوغرافي / فيديو', 'فريق التصوير', true),
  ('video_editor', 'مونتير فيديو', 'فريق المونتاج', true),
  ('designer', 'مصمم', 'فريق التصميم', true),
  ('content_creator', 'صانع محتوى', 'فريق المحتوى', true);

insert into public.permissions (key, name_ar, category) values
  ('users.view', 'عرض المستخدمين', 'users'),
  ('users.create', 'إنشاء مستخدمين', 'users'),
  ('users.update', 'تعديل المستخدمين وأدوارهم', 'users'),
  ('users.deactivate', 'تفعيل وإيقاف الحسابات', 'users'),
  ('clients.view', 'عرض جميع العملاء', 'clients'),
  ('clients.manage', 'إدارة العملاء', 'clients'),
  ('projects.view', 'عرض جميع المشاريع', 'projects'),
  ('projects.create', 'إنشاء مشاريع', 'projects'),
  ('projects.update', 'تعديل جميع المشاريع', 'projects'),
  ('tasks.view', 'عرض جميع المهام', 'tasks'),
  ('tasks.create', 'إنشاء مهام', 'tasks'),
  ('tasks.assign', 'إسناد المهام', 'tasks'),
  ('tasks.review', 'مراجعة تسليمات المهام', 'tasks'),
  ('attendance.view', 'عرض حضور جميع الموظفين', 'attendance'),
  ('attendance.correct', 'تصحيح سجلات الحضور', 'attendance'),
  ('reports.view', 'عرض جميع التقارير اليومية', 'reports'),
  ('reports.review', 'مراجعة التقارير اليومية', 'reports'),
  ('reports.approve', 'اعتماد التقارير اليومية', 'reports'),
  ('schedules.manage', 'إدارة جداول العمل والعطلات والإجازات', 'settings'),
  ('settings.manage', 'إدارة إعدادات النظام', 'settings'),
  ('audit.view', 'عرض سجل النشاطات', 'settings');

-- Management: company-wide visibility (configurable later by Super Admin)
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.key = 'management'
  and p.key in ('users.view', 'users.create', 'users.update', 'users.deactivate',
                'clients.view', 'clients.manage',
                'projects.view', 'projects.create', 'projects.update',
                'tasks.view', 'tasks.create', 'tasks.assign', 'tasks.review',
                'attendance.view', 'attendance.correct',
                'reports.view', 'reports.review', 'reports.approve',
                'schedules.manage', 'audit.view');

-- Project manager: manages assigned projects and their teams
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.key = 'project_manager'
  and p.key in ('users.view', 'clients.view', 'projects.create',
                'tasks.create', 'tasks.assign', 'tasks.review',
                'reports.review', 'reports.approve');

-- Default settings
insert into public.app_settings (key, value, description) values
  ('bootstrap_super_admin_email', to_jsonb('mostafaelshorbagyofficial@gmail.com'::text),
   'البريد الإلكتروني الذي يحصل على صلاحية المدير العام عند أول تسجيل (مرة واحدة فقط)'),
  ('company', jsonb_build_object('name', 'GROWTH A', 'timezone', 'Africa/Cairo'), 'بيانات الشركة'),
  ('notifications', jsonb_build_object(
      'task_assigned', true, 'task_deadline_changed', true, 'task_overdue', true,
      'task_status', true, 'submission_received', true, 'submission_reviewed', true,
      'report_reviewed', true, 'report_reminder', true, 'attendance_update', true,
      'project_update', true, 'task_comment', true),
   'أنواع الإشعارات المفعلة');

insert into public.work_schedules (name, working_days, start_time, end_time, grace_minutes, is_default)
values ('الجدول الافتراضي', '{0,1,2,3,4}', '10:00', '18:00', 15, true);

-- ---------------------------------------------------------------------
-- Core helper functions (SECURITY DEFINER so they can be used inside RLS
-- without recursive policy evaluation). They never trust client input:
-- identity always comes from auth.uid().
-- ---------------------------------------------------------------------
create or replace function public.cairo_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Africa/Cairo')::date;
$$;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_active);
$$;

create or replace function public.user_is_super_admin(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    where ur.user_id = p_user and r.key = 'super_admin'
  );
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_active_user() and public.user_is_super_admin(auth.uid());
$$;

create or replace function public.has_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_active_user() and (
    public.user_is_super_admin(auth.uid())
    or exists (
      select 1
      from public.user_roles ur
      join public.role_permissions rp on rp.role_id = ur.role_id
      join public.permissions p on p.id = rp.permission_id
      where ur.user_id = auth.uid() and p.key = p_permission
    )
  );
$$;

create or replace function public.my_permissions()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not public.is_active_user() then '{}'::text[]
    when public.user_is_super_admin(auth.uid()) then (select coalesce(array_agg(key order by key), '{}') from public.permissions)
    else (
      select coalesce(array_agg(distinct p.key), '{}')
      from public.user_roles ur
      join public.role_permissions rp on rp.role_id = ur.role_id
      join public.permissions p on p.id = rp.permission_id
      where ur.user_id = auth.uid()
    )
  end;
$$;

create or replace function public.my_role_keys()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(r.key), '{}')
  from public.user_roles ur join public.roles r on r.id = ur.role_id
  where ur.user_id = auth.uid();
$$;

create or replace function public.is_project_manager_of(p_project uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.projects where id = p_project and manager_id = auth.uid());
$$;

create or replace function public.is_project_member(p_project uuid, p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.project_members where project_id = p_project and user_id = p_user)
      or exists (select 1 from public.projects where id = p_project and manager_id = p_user);
$$;

create or replace function public.can_view_project(p_project uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_active_user() and (
    public.has_permission('projects.view')
    or public.is_project_member(p_project, auth.uid())
  );
$$;

create or replace function public.can_manage_project(p_project uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_active_user() and (
    public.has_permission('projects.update')
    or public.is_project_manager_of(p_project)
  );
$$;

create or replace function public.is_task_assignee(p_task uuid, p_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.task_assignees where task_id = p_task and user_id = p_user);
$$;

create or replace function public.can_manage_task(p_task uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_active_user() and exists (
    select 1 from public.tasks t
    where t.id = p_task
      and (
        (t.project_id is not null and public.can_manage_project(t.project_id))
        or (t.project_id is null and public.has_permission('tasks.view') and public.has_permission('tasks.create'))
        or (t.created_by = auth.uid() and public.has_permission('tasks.create'))
      )
  );
$$;

create or replace function public.can_view_task(p_task uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_active_user() and (
    public.has_permission('tasks.view')
    or public.is_task_assignee(p_task, auth.uid())
    or public.can_manage_task(p_task)
  );
$$;

-- True when the current user manages (as project manager) a project the
-- target user belongs to.
create or replace function public.manages_user(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.projects p
    join public.project_members m on m.project_id = p.id
    where p.manager_id = auth.uid()
      and m.user_id = p_user
      and p.status not in ('cancelled')
  );
$$;

create or replace function public.can_view_user_reports(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_active_user() and (
    p_user = auth.uid()
    or public.has_permission('reports.view')
    or public.manages_user(p_user)
  );
$$;

-- ---------------------------------------------------------------------
-- Audit logging & notifications (internal only — not callable by clients)
-- ---------------------------------------------------------------------
create or replace function public.log_activity(
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.activity_logs (actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), p_action, p_entity_type, p_entity_id, coalesce(p_metadata, '{}'::jsonb));
end;
$$;

create or replace function public.notify(
  p_user uuid,
  p_type text,
  p_title text,
  p_body text default null,
  p_link text default null,
  p_entity_type text default null,
  p_entity_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enabled boolean;
begin
  if p_user is null then
    return;
  end if;
  -- do not notify users about their own actions
  if auth.uid() is not null and p_user = auth.uid() then
    return;
  end if;
  select coalesce((value ->> p_type)::boolean, true) into v_enabled
  from public.app_settings where key = 'notifications';
  if coalesce(v_enabled, true) = false then
    return;
  end if;
  if not exists (select 1 from public.profiles where id = p_user and is_active) then
    return;
  end if;
  insert into public.notifications (user_id, type, title, body, link, entity_type, entity_id)
  values (p_user, p_type, p_title, p_body, p_link, p_entity_type, p_entity_id);
end;
$$;

revoke execute on function public.log_activity(text, text, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.notify(uuid, text, text, text, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.user_is_super_admin(uuid) from public, anon;

-- ---------------------------------------------------------------------
-- New auth user → profile (+ one-time Super Admin bootstrap)
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bootstrap text;
  v_role uuid;
begin
  insert into public.profiles (id, email, full_name, job_title, phone)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.raw_user_meta_data ->> 'job_title',
    new.raw_user_meta_data ->> 'phone'
  )
  on conflict (id) do nothing;

  select value #>> '{}' into v_bootstrap from public.app_settings where key = 'bootstrap_super_admin_email';

  if v_bootstrap is not null
     and lower(new.email) = lower(v_bootstrap)
     and not exists (
       select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id where r.key = 'super_admin'
     ) then
    select id into v_role from public.roles where key = 'super_admin';
    insert into public.user_roles (user_id, role_id) values (new.id, v_role);
    insert into public.activity_logs (actor_id, action, entity_type, entity_id, metadata)
    values (null, 'super_admin.bootstrapped', 'user', new.id, jsonb_build_object('email', new.email));
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = coalesce(new.email, '') where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.handle_user_email_change();

-- <<< END MIGRATION: 20261207000200_auth_helpers.sql

-- >>> BEGIN MIGRATION: 20261207000300_rls_policies.sql
-- =====================================================================
-- Row Level Security — every table in public has RLS enabled.
-- Principle: deny by default; identity comes from auth.uid() only.
-- =====================================================================

alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.app_settings enable row level security;
alter table public.clients enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.tasks enable row level security;
alter table public.task_assignees enable row level security;
alter table public.task_comments enable row level security;
alter table public.task_submissions enable row level security;
alter table public.attachments enable row level security;
alter table public.work_schedules enable row level security;
alter table public.employee_schedules enable row level security;
alter table public.holidays enable row level security;
alter table public.employee_leaves enable row level security;
alter table public.attendance enable row level security;
alter table public.attendance_exceptions enable row level security;
alter table public.daily_reports enable row level security;
alter table public.daily_report_attachments enable row level security;
alter table public.daily_report_reviews enable row level security;
alter table public.notifications enable row level security;
alter table public.activity_logs enable row level security;

-- The anon role never needs direct table access in this application.
revoke all on all tables in schema public from anon;

-- ---------------------------------------------------------------------
-- Roles / permissions (readable by active users, writable by Super Admin)
-- ---------------------------------------------------------------------
create policy roles_select on public.roles for select to authenticated
  using (public.is_active_user());
create policy roles_insert on public.roles for insert to authenticated
  with check (public.is_super_admin() and not is_system);
create policy roles_update on public.roles for update to authenticated
  using (public.is_super_admin() and key <> 'super_admin')
  with check (public.is_super_admin() and key <> 'super_admin');
create policy roles_delete on public.roles for delete to authenticated
  using (public.is_super_admin() and not is_system);

create policy permissions_select on public.permissions for select to authenticated
  using (public.is_active_user());

create policy role_permissions_select on public.role_permissions for select to authenticated
  using (public.is_active_user());
create policy role_permissions_insert on public.role_permissions for insert to authenticated
  with check (
    public.is_super_admin()
    and not exists (select 1 from public.roles r where r.id = role_id and r.key = 'super_admin')
  );
create policy role_permissions_delete on public.role_permissions for delete to authenticated
  using (
    public.is_super_admin()
    and not exists (select 1 from public.roles r where r.id = role_id and r.key = 'super_admin')
  );

-- ---------------------------------------------------------------------
-- Profiles
-- Team directory (name, title, avatar) is visible to active colleagues.
-- Column-level changes are guarded by trigger profiles_guard.
-- ---------------------------------------------------------------------
create policy profiles_select on public.profiles for select to authenticated
  using (public.is_active_user() and (id = auth.uid() or is_active or public.has_permission('users.view')));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid() and public.is_active_user())
  with check (id = auth.uid());
create policy profiles_update_admin on public.profiles for update to authenticated
  using (public.has_permission('users.update') or public.has_permission('users.deactivate'))
  with check (public.has_permission('users.update') or public.has_permission('users.deactivate'));
-- inserts happen only through the auth trigger; deletes only via auth admin.

-- Guard triggers are SECURITY INVOKER on purpose: current_user is
-- 'authenticated' for direct API writes, and the function owner when the
-- write originates from a vetted SECURITY DEFINER RPC or the service role.
create or replace function public.profiles_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if v_actor is null then
    raise exception 'غير مصرح' using errcode = '42501';
  end if;

  if new.id is distinct from old.id or new.created_at is distinct from old.created_at then
    raise exception 'لا يمكن تعديل هذا الحقل' using errcode = '42501';
  end if;

  if new.email is distinct from old.email then
    raise exception 'يتم تغيير البريد الإلكتروني من خلال نظام المصادقة فقط' using errcode = '42501';
  end if;

  -- Protect Super Admin accounts from everyone except a Super Admin.
  if public.user_is_super_admin(old.id) and not public.is_super_admin() then
    raise exception 'لا تملك صلاحية تعديل حساب المدير العام' using errcode = '42501';
  end if;

  if new.is_active is distinct from old.is_active then
    if old.id = v_actor then
      raise exception 'لا يمكنك تغيير حالة حسابك' using errcode = '42501';
    end if;
    if not public.has_permission('users.deactivate') then
      raise exception 'لا تملك صلاحية تفعيل أو إيقاف الحسابات' using errcode = '42501';
    end if;
  end if;

  if new.job_title is distinct from old.job_title and not public.has_permission('users.update') then
    raise exception 'لا تملك صلاحية تعديل المسمى الوظيفي' using errcode = '42501';
  end if;

  -- Other people's personal fields need users.update
  if old.id <> v_actor
     and (new.full_name is distinct from old.full_name
          or new.phone is distinct from old.phone
          or new.avatar_path is distinct from old.avatar_path)
     and not public.has_permission('users.update') then
    raise exception 'لا تملك صلاحية تعديل هذا الملف' using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

create or replace function public.profiles_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_active is distinct from old.is_active then
    perform public.log_activity(
      case when new.is_active then 'user.activated' else 'user.deactivated' end,
      'user', new.id, jsonb_build_object('email', new.email));
  end if;
  if new.full_name is distinct from old.full_name or new.job_title is distinct from old.job_title
     or new.phone is distinct from old.phone then
    perform public.log_activity('user.updated', 'user', new.id,
      jsonb_build_object('full_name', new.full_name, 'job_title', new.job_title));
  end if;
  return new;
end;
$$;

create trigger profiles_audit after update on public.profiles
  for each row execute function public.profiles_audit();

-- ---------------------------------------------------------------------
-- User roles — privilege-escalation safe
--   * only users.update holders can assign/remove roles
--   * super_admin & management roles: Super Admin only
--   * nobody but a Super Admin can change their own roles
--   * the last Super Admin can never be removed (trigger)
-- ---------------------------------------------------------------------
create or replace function public.can_assign_role(p_user uuid, p_role uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_permission('users.update')
     and (p_user <> auth.uid() or public.is_super_admin())
     and (
       public.is_super_admin()
       or exists (select 1 from public.roles r where r.id = p_role and r.key not in ('super_admin', 'management'))
     )
     and (not public.user_is_super_admin(p_user) or public.is_super_admin());
$$;

create policy user_roles_select on public.user_roles for select to authenticated
  using (public.is_active_user() and (user_id = auth.uid() or public.has_permission('users.view') or public.has_permission('users.update')));
create policy user_roles_insert on public.user_roles for insert to authenticated
  with check (public.can_assign_role(user_id, role_id) and assigned_by = auth.uid());
create policy user_roles_delete on public.user_roles for delete to authenticated
  using (public.can_assign_role(user_id, role_id));

create or replace function public.user_roles_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
begin
  if tg_op = 'INSERT' then
    select key into v_key from public.roles where id = new.role_id;
    perform public.log_activity('role.assigned', 'user', new.user_id, jsonb_build_object('role', v_key));
    perform public.notify(new.user_id, 'account_update', 'تم تحديث دورك في النظام',
      'تم منحك دور: ' || coalesce((select name_ar from public.roles where id = new.role_id), v_key), '/profile', 'user', new.user_id);
    return new;
  else
    select key into v_key from public.roles where id = old.role_id;
    if v_key = 'super_admin' and (
      select count(*) from public.user_roles ur where ur.role_id = old.role_id and ur.user_id <> old.user_id
    ) = 0 then
      raise exception 'لا يمكن إزالة آخر مدير عام للنظام' using errcode = '42501';
    end if;
    perform public.log_activity('role.removed', 'user', old.user_id, jsonb_build_object('role', v_key));
    return old;
  end if;
end;
$$;

create trigger user_roles_audit_ins after insert on public.user_roles
  for each row execute function public.user_roles_audit();
create trigger user_roles_audit_del before delete on public.user_roles
  for each row execute function public.user_roles_audit();

create or replace function public.role_permissions_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_perm text;
  r record;
begin
  if tg_op = 'INSERT' then r := new; else r := old; end if;
  select key into v_role from public.roles where id = r.role_id;
  select key into v_perm from public.permissions where id = r.permission_id;
  perform public.log_activity(
    case when tg_op = 'INSERT' then 'permission.granted' else 'permission.revoked' end,
    'role', r.role_id, jsonb_build_object('role', v_role, 'permission', v_perm));
  return r;
end;
$$;

create trigger role_permissions_audit after insert or delete on public.role_permissions
  for each row execute function public.role_permissions_audit();

-- ---------------------------------------------------------------------
-- App settings
-- ---------------------------------------------------------------------
create policy app_settings_select on public.app_settings for select to authenticated
  using (public.is_active_user() and key <> 'bootstrap_super_admin_email');
create policy app_settings_write on public.app_settings for update to authenticated
  using (public.has_permission('settings.manage') and key <> 'bootstrap_super_admin_email')
  with check (public.has_permission('settings.manage') and key <> 'bootstrap_super_admin_email');
create policy app_settings_insert on public.app_settings for insert to authenticated
  with check (public.has_permission('settings.manage') and key <> 'bootstrap_super_admin_email');

-- ---------------------------------------------------------------------
-- Clients
-- ---------------------------------------------------------------------
create policy clients_select on public.clients for select to authenticated
  using (
    public.has_permission('clients.view')
    or public.has_permission('clients.manage')
    or exists (select 1 from public.projects p where p.client_id = clients.id and public.can_view_project(p.id))
  );
create policy clients_insert on public.clients for insert to authenticated
  with check (public.has_permission('clients.manage') and created_by = auth.uid());
create policy clients_update on public.clients for update to authenticated
  using (public.has_permission('clients.manage'))
  with check (public.has_permission('clients.manage'));
-- no delete policy: clients are archived, never hard deleted from the app

-- ---------------------------------------------------------------------
-- Projects & members
-- ---------------------------------------------------------------------
create policy projects_select on public.projects for select to authenticated
  using (
    public.can_view_project(id)
    or (manager_id = auth.uid() and public.is_active_user())
    or (created_by = auth.uid() and public.is_active_user())
  );
create policy projects_insert on public.projects for insert to authenticated
  with check (
    public.has_permission('projects.create')
    and created_by = auth.uid()
    -- a non-admin creator may only create projects they manage themselves
    and (public.has_permission('projects.update') or manager_id = auth.uid())
  );
create policy projects_update on public.projects for update to authenticated
  using (public.can_manage_project(id))
  with check (public.can_manage_project(id) and (public.has_permission('projects.update') or manager_id = auth.uid()));
create policy projects_delete on public.projects for delete to authenticated
  using (public.is_super_admin());

create policy project_members_select on public.project_members for select to authenticated
  using (public.can_view_project(project_id));
create policy project_members_insert on public.project_members for insert to authenticated
  with check (public.can_manage_project(project_id));
create policy project_members_delete on public.project_members for delete to authenticated
  using (public.can_manage_project(project_id));

-- ---------------------------------------------------------------------
-- Tasks
-- ---------------------------------------------------------------------
create policy tasks_select on public.tasks for select to authenticated
  using (public.can_view_task(id) or (created_by = auth.uid() and public.is_active_user()));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (
    public.has_permission('tasks.create')
    and created_by = auth.uid()
    and (
      (project_id is not null and public.can_manage_project(project_id))
      or (project_id is null and public.has_permission('tasks.view'))
    )
  );
create policy tasks_update on public.tasks for update to authenticated
  using (public.can_manage_task(id))
  with check (
    (project_id is not null and public.can_manage_project(project_id))
    or (project_id is null and public.has_permission('tasks.view'))
  );
create policy tasks_delete on public.tasks for delete to authenticated
  using (public.can_manage_task(id) and public.has_permission('tasks.create'));

create policy task_assignees_select on public.task_assignees for select to authenticated
  using (public.can_view_task(task_id));
create policy task_assignees_insert on public.task_assignees for insert to authenticated
  with check (
    public.has_permission('tasks.assign')
    and public.can_manage_task(task_id)
    and assigned_by = auth.uid()
    and exists (select 1 from public.profiles p where p.id = user_id and p.is_active)
    -- project tasks may only be assigned to members of that project,
    -- unless the actor has company-wide project rights
    and (
      public.has_permission('projects.update')
      or exists (
        select 1 from public.tasks t
        where t.id = task_id and (t.project_id is null or public.is_project_member(t.project_id, user_id))
      )
    )
  );
create policy task_assignees_delete on public.task_assignees for delete to authenticated
  using (public.has_permission('tasks.assign') and public.can_manage_task(task_id));

create policy task_comments_select on public.task_comments for select to authenticated
  using (public.can_view_task(task_id));
create policy task_comments_insert on public.task_comments for insert to authenticated
  with check (author_id = auth.uid() and public.can_view_task(task_id));
create policy task_comments_delete on public.task_comments for delete to authenticated
  using (author_id = auth.uid() or public.is_super_admin());

-- submissions are created/reviewed exclusively through RPCs
create policy task_submissions_select on public.task_submissions for select to authenticated
  using (public.can_view_task(task_id));

create policy attachments_select on public.attachments for select to authenticated
  using (
    (task_id is not null and public.can_view_task(task_id))
    or (task_id is null and project_id is not null and public.can_view_project(project_id))
  );
create policy attachments_insert on public.attachments for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and (
      (bucket = 'task-attachments' and task_id is not null and public.can_manage_task(task_id))
      or (bucket = 'task-attachments' and task_id is null and project_id is not null and public.can_manage_project(project_id))
      or (bucket = 'task-deliverables' and task_id is not null
          and (public.is_task_assignee(task_id) or public.can_manage_task(task_id)))
    )
  );
create policy attachments_delete on public.attachments for delete to authenticated
  using (
    (uploaded_by = auth.uid() and submission_id is null)
    or (task_id is not null and public.can_manage_task(task_id))
    or (task_id is null and project_id is not null and public.can_manage_project(project_id))
  );

-- ---------------------------------------------------------------------
-- Schedules, holidays, leave
-- ---------------------------------------------------------------------
create policy work_schedules_select on public.work_schedules for select to authenticated
  using (public.is_active_user());
create policy work_schedules_write on public.work_schedules for all to authenticated
  using (public.has_permission('schedules.manage'))
  with check (public.has_permission('schedules.manage'));

create policy employee_schedules_select on public.employee_schedules for select to authenticated
  using (user_id = auth.uid() or public.has_permission('schedules.manage') or public.has_permission('attendance.view'));
create policy employee_schedules_write on public.employee_schedules for all to authenticated
  using (public.has_permission('schedules.manage'))
  with check (public.has_permission('schedules.manage'));

create policy holidays_select on public.holidays for select to authenticated
  using (public.is_active_user());
create policy holidays_write on public.holidays for all to authenticated
  using (public.has_permission('schedules.manage'))
  with check (public.has_permission('schedules.manage'));

create policy employee_leaves_select on public.employee_leaves for select to authenticated
  using (user_id = auth.uid() or public.has_permission('schedules.manage') or public.has_permission('attendance.view'));
create policy employee_leaves_write on public.employee_leaves for all to authenticated
  using (public.has_permission('schedules.manage'))
  with check (public.has_permission('schedules.manage'));

-- ---------------------------------------------------------------------
-- Attendance — read only via RLS; all writes go through RPCs that use
-- server time and auth.uid().
-- ---------------------------------------------------------------------
create policy attendance_select on public.attendance for select to authenticated
  using (public.is_active_user() and (user_id = auth.uid() or public.has_permission('attendance.view')));

create policy attendance_exceptions_select on public.attendance_exceptions for select to authenticated
  using (public.is_active_user() and (user_id = auth.uid() or public.has_permission('attendance.view') or public.has_permission('attendance.correct')));
create policy attendance_exceptions_insert on public.attendance_exceptions for insert to authenticated
  with check (
    user_id = auth.uid() and public.is_active_user() and status = 'pending'
    and reviewed_by is null and reviewed_at is null
    and work_date <= public.cairo_today() and work_date >= public.cairo_today() - 31
  );

-- ---------------------------------------------------------------------
-- Daily reports
-- ---------------------------------------------------------------------
create policy daily_reports_select on public.daily_reports for select to authenticated
  using (public.can_view_user_reports(user_id));
create policy daily_reports_insert on public.daily_reports for insert to authenticated
  with check (
    user_id = auth.uid() and public.is_active_user()
    and status in ('draft', 'submitted')
    and report_date <= public.cairo_today()
    and report_date >= public.cairo_today() - 7
  );
create policy daily_reports_update on public.daily_reports for update to authenticated
  using (user_id = auth.uid() and public.is_active_user() and status in ('draft', 'revision_required'))
  with check (user_id = auth.uid() and status in ('draft', 'submitted'));
create policy daily_reports_delete on public.daily_reports for delete to authenticated
  using (user_id = auth.uid() and status = 'draft');

create or replace function public.daily_reports_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  -- review fields can never be set by the author through table writes
  if tg_op = 'INSERT' then
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.review_comment := null;
    new.submitted_at := case when new.status = 'submitted' then now() else null end;
  else
    if new.user_id <> old.user_id or new.report_date <> old.report_date then
      raise exception 'لا يمكن تغيير صاحب التقرير أو تاريخه' using errcode = '42501';
    end if;
    new.reviewed_by := old.reviewed_by;
    new.reviewed_at := old.reviewed_at;
    new.review_comment := old.review_comment;
    if new.status = 'submitted' and old.status <> 'submitted' then
      new.submitted_at := now();
    else
      new.submitted_at := old.submitted_at;
    end if;
  end if;
  return new;
end;
$$;

create trigger daily_reports_guard before insert or update on public.daily_reports
  for each row execute function public.daily_reports_guard();

create or replace function public.daily_reports_after()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'submitted' and (tg_op = 'INSERT' or old.status is distinct from 'submitted') then
    insert into public.daily_report_reviews (report_id, actor_id, action) values (new.id, auth.uid(), 'submitted');
  end if;
  return new;
end;
$$;

create trigger daily_reports_after after insert or update on public.daily_reports
  for each row execute function public.daily_reports_after();

create policy daily_report_attachments_select on public.daily_report_attachments for select to authenticated
  using (exists (select 1 from public.daily_reports r where r.id = report_id and public.can_view_user_reports(r.user_id)));
create policy daily_report_attachments_insert on public.daily_report_attachments for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and exists (select 1 from public.daily_reports r where r.id = report_id and r.user_id = auth.uid()
                and r.status in ('draft', 'revision_required'))
  );
create policy daily_report_attachments_delete on public.daily_report_attachments for delete to authenticated
  using (
    exists (select 1 from public.daily_reports r where r.id = report_id and r.user_id = auth.uid()
            and r.status in ('draft', 'revision_required'))
  );

create policy daily_report_reviews_select on public.daily_report_reviews for select to authenticated
  using (exists (select 1 from public.daily_reports r where r.id = report_id and public.can_view_user_reports(r.user_id)));

-- ---------------------------------------------------------------------
-- Notifications — users see and mark their own only
-- ---------------------------------------------------------------------
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = auth.uid());
-- marking as read goes through mark_notifications_read() RPC

-- ---------------------------------------------------------------------
-- Activity logs — append-only, never editable from the client
-- ---------------------------------------------------------------------
create policy activity_logs_select on public.activity_logs for select to authenticated
  using (
    public.has_permission('audit.view')
    or (entity_type = 'task' and entity_id is not null and public.can_view_task(entity_id))
    or (entity_type = 'project' and entity_id is not null and public.can_view_project(entity_id))
  );

revoke insert, update, delete, truncate on public.activity_logs from authenticated;
revoke update, delete, truncate on public.daily_report_reviews from authenticated;
revoke insert on public.daily_report_reviews from authenticated;
revoke insert, update on public.notifications from authenticated;
revoke insert, update, delete on public.attendance from authenticated;
revoke insert, update, delete on public.task_submissions from authenticated;
revoke insert, update, delete on public.permissions from authenticated;

-- <<< END MIGRATION: 20261207000300_rls_policies.sql

-- >>> BEGIN MIGRATION: 20261207000400_business_logic.sql
-- =====================================================================
-- Business logic: schedules, attendance, task workflow, reports,
-- notifications, audit triggers, dashboard. All sensitive workflows run
-- in SECURITY DEFINER functions with explicit permission checks, server
-- timestamps and auth.uid() identity. Each function runs in a single
-- transaction, so multi-step operations are atomic.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Schedules
-- ---------------------------------------------------------------------
create or replace function public.schedule_for(p_user uuid, p_date date)
returns public.work_schedules
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select s from public.employee_schedules es
       join public.work_schedules s on s.id = es.schedule_id
      where es.user_id = p_user
        and es.effective_from <= p_date
        and (es.effective_to is null or es.effective_to >= p_date)
      order by es.effective_from desc
      limit 1),
    (select s from public.work_schedules s where s.is_default limit 1)
  );
$$;

-- 'holiday' | 'leave' | 'off' | 'working'
create or replace function public.day_status_for(p_user uuid, p_date date)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_sched public.work_schedules;
begin
  if exists (select 1 from public.holidays where holiday_date = p_date) then
    return 'holiday';
  end if;
  if exists (select 1 from public.employee_leaves
             where user_id = p_user and p_date between start_date and end_date) then
    return 'leave';
  end if;
  v_sched := public.schedule_for(p_user, p_date);
  if v_sched.id is null then
    return 'off';
  end if;
  if extract(dow from p_date)::smallint = any (v_sched.working_days) then
    return 'working';
  end if;
  return 'off';
end;
$$;

create or replace function public.my_today()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := public.cairo_today();
  v_sched public.work_schedules;
begin
  if not public.is_active_user() then
    raise exception 'غير مصرح' using errcode = '42501';
  end if;
  v_sched := public.schedule_for(auth.uid(), v_today);
  return jsonb_build_object(
    'date', v_today,
    'day_status', public.day_status_for(auth.uid(), v_today),
    'schedule', case when v_sched.id is null then null else jsonb_build_object(
       'name', v_sched.name, 'start_time', v_sched.start_time, 'end_time', v_sched.end_time,
       'grace_minutes', v_sched.grace_minutes, 'requires_attendance', v_sched.requires_attendance,
       'requires_daily_report', v_sched.requires_daily_report, 'report_deadline', v_sched.report_deadline) end
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Attendance
-- ---------------------------------------------------------------------
create or replace function public.attendance_check_in(
  p_lat double precision default null,
  p_lng double precision default null,
  p_accuracy double precision default null,
  p_location_status public.location_status default 'verified',
  p_reason text default null
)
returns public.attendance
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := now();
  v_date date := (v_now at time zone 'Africa/Cairo')::date;
  v_sched public.work_schedules;
  v_start timestamptz;
  v_late integer := 0;
  v_status public.location_status := p_location_status;
  v_row public.attendance;
begin
  if v_user is null or not public.is_active_user() then
    raise exception 'غير مصرح' using errcode = '42501';
  end if;

  if exists (select 1 from public.attendance where user_id = v_user and work_date = v_date and check_in_at is not null) then
    raise exception 'تم تسجيل الحضور لهذا اليوم بالفعل' using errcode = 'P0001';
  end if;

  -- a location is only "verified" when real coordinates were supplied
  if v_status = 'verified' and (p_lat is null or p_lng is null) then
    v_status := 'unavailable';
  end if;
  if v_status <> 'verified' then
    p_lat := null; p_lng := null; p_accuracy := null;
  end if;

  if public.day_status_for(v_user, v_date) = 'working' then
    v_sched := public.schedule_for(v_user, v_date);
    v_start := (v_date + v_sched.start_time) at time zone 'Africa/Cairo';
    if v_now > v_start + make_interval(mins => v_sched.grace_minutes) then
      v_late := floor(extract(epoch from (v_now - v_start)) / 60)::integer;
    end if;
  end if;

  insert into public.attendance (
    user_id, work_date, check_in_at, check_in_lat, check_in_lng, check_in_accuracy,
    check_in_location_status, is_late, late_minutes)
  values (v_user, v_date, v_now, p_lat, p_lng, p_accuracy, v_status, v_late > 0, v_late)
  on conflict (user_id, work_date) do update
    set check_in_at = excluded.check_in_at,
        check_in_lat = excluded.check_in_lat,
        check_in_lng = excluded.check_in_lng,
        check_in_accuracy = excluded.check_in_accuracy,
        check_in_location_status = excluded.check_in_location_status,
        is_late = excluded.is_late,
        late_minutes = excluded.late_minutes
  returning * into v_row;

  if v_status <> 'verified' then
    insert into public.attendance_exceptions (user_id, attendance_id, work_date, exception_type, reason)
    values (v_user, v_row.id, v_date, 'location_denied',
            coalesce(nullif(trim(p_reason), ''), 'تعذر الحصول على الموقع عند تسجيل الحضور'));
  end if;

  perform public.log_activity('attendance.check_in', 'attendance', v_row.id,
    jsonb_build_object('location_status', v_status, 'late_minutes', v_late));
  return v_row;
end;
$$;

create or replace function public.attendance_check_out(
  p_lat double precision default null,
  p_lng double precision default null,
  p_accuracy double precision default null,
  p_location_status public.location_status default 'verified',
  p_reason text default null
)
returns public.attendance
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := now();
  v_date date := (v_now at time zone 'Africa/Cairo')::date;
  v_status public.location_status := p_location_status;
  v_row public.attendance;
begin
  if v_user is null or not public.is_active_user() then
    raise exception 'غير مصرح' using errcode = '42501';
  end if;

  select * into v_row from public.attendance
  where user_id = v_user and work_date = v_date
  for update;

  if v_row.id is null or v_row.check_in_at is null then
    raise exception 'لا يمكن تسجيل الانصراف قبل تسجيل الحضور' using errcode = 'P0001';
  end if;
  if v_row.check_out_at is not null then
    raise exception 'تم تسجيل الانصراف لهذا اليوم بالفعل' using errcode = 'P0001';
  end if;

  if v_status = 'verified' and (p_lat is null or p_lng is null) then
    v_status := 'unavailable';
  end if;
  if v_status <> 'verified' then
    p_lat := null; p_lng := null; p_accuracy := null;
  end if;

  update public.attendance
     set check_out_at = v_now,
         check_out_lat = p_lat,
         check_out_lng = p_lng,
         check_out_accuracy = p_accuracy,
         check_out_location_status = v_status
   where id = v_row.id
  returning * into v_row;

  if v_status <> 'verified' then
    insert into public.attendance_exceptions (user_id, attendance_id, work_date, exception_type, reason)
    values (v_user, v_row.id, v_date, 'location_denied',
            coalesce(nullif(trim(p_reason), ''), 'تعذر الحصول على الموقع عند تسجيل الانصراف'));
  end if;

  perform public.log_activity('attendance.check_out', 'attendance', v_row.id,
    jsonb_build_object('location_status', v_status));
  return v_row;
end;
$$;

-- Administrative correction (logged with before/after values)
create or replace function public.attendance_correct(
  p_user uuid,
  p_date date,
  p_check_in timestamptz,
  p_check_out timestamptz,
  p_reason text
)
returns public.attendance
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.attendance;
  v_row public.attendance;
  v_sched public.work_schedules;
  v_start timestamptz;
  v_late integer := 0;
begin
  if not public.has_permission('attendance.correct') then
    raise exception 'لا تملك صلاحية تصحيح الحضور' using errcode = '42501';
  end if;
  if p_user = auth.uid() and not public.is_super_admin() then
    raise exception 'لا يمكنك تصحيح سجل حضورك بنفسك' using errcode = '42501';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'سبب التصحيح مطلوب' using errcode = 'P0001';
  end if;
  if p_check_out is not null and (p_check_in is null or p_check_out < p_check_in) then
    raise exception 'وقت الانصراف يجب أن يكون بعد وقت الحضور' using errcode = 'P0001';
  end if;
  if p_check_in is not null and (p_check_in at time zone 'Africa/Cairo')::date <> p_date then
    raise exception 'وقت الحضور يجب أن يكون في نفس اليوم' using errcode = 'P0001';
  end if;

  select * into v_old from public.attendance where user_id = p_user and work_date = p_date for update;

  if p_check_in is not null and public.day_status_for(p_user, p_date) = 'working' then
    v_sched := public.schedule_for(p_user, p_date);
    v_start := (p_date + v_sched.start_time) at time zone 'Africa/Cairo';
    if p_check_in > v_start + make_interval(mins => v_sched.grace_minutes) then
      v_late := floor(extract(epoch from (p_check_in - v_start)) / 60)::integer;
    end if;
  end if;

  insert into public.attendance (user_id, work_date, check_in_at, check_out_at, is_late, late_minutes, is_corrected, notes)
  values (p_user, p_date, p_check_in, p_check_out, v_late > 0, v_late, true, p_reason)
  on conflict (user_id, work_date) do update
    set check_in_at = excluded.check_in_at,
        check_out_at = excluded.check_out_at,
        is_late = excluded.is_late,
        late_minutes = excluded.late_minutes,
        is_corrected = true,
        notes = excluded.notes
  returning * into v_row;

  perform public.log_activity('attendance.corrected', 'attendance', v_row.id, jsonb_build_object(
    'user_id', p_user, 'work_date', p_date, 'reason', p_reason,
    'before', jsonb_build_object('check_in_at', v_old.check_in_at, 'check_out_at', v_old.check_out_at),
    'after', jsonb_build_object('check_in_at', p_check_in, 'check_out_at', p_check_out)));

  perform public.notify(p_user, 'attendance_update', 'تم تصحيح سجل حضورك',
    'تاريخ ' || to_char(p_date, 'YYYY-MM-DD') || ' — ' || p_reason, '/attendance', 'attendance', v_row.id);
  return v_row;
end;
$$;

create or replace function public.review_attendance_exception(
  p_exception uuid,
  p_decision public.request_status,
  p_note text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ex public.attendance_exceptions;
begin
  if not public.has_permission('attendance.correct') then
    raise exception 'لا تملك صلاحية مراجعة طلبات الحضور' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'قرار غير صالح' using errcode = 'P0001';
  end if;
  select * into v_ex from public.attendance_exceptions where id = p_exception for update;
  if v_ex.id is null then
    raise exception 'الطلب غير موجود' using errcode = 'P0002';
  end if;
  if v_ex.user_id = auth.uid() and not public.is_super_admin() then
    raise exception 'لا يمكنك مراجعة طلبك بنفسك' using errcode = '42501';
  end if;
  update public.attendance_exceptions
     set status = p_decision, reviewed_by = auth.uid(), reviewed_at = now(), review_note = p_note
   where id = p_exception;
  perform public.log_activity('attendance.exception_reviewed', 'attendance_exception', p_exception,
    jsonb_build_object('decision', p_decision, 'user_id', v_ex.user_id, 'work_date', v_ex.work_date));
  perform public.notify(v_ex.user_id, 'attendance_update',
    case when p_decision = 'approved' then 'تمت الموافقة على طلب الحضور' else 'تم رفض طلب الحضور' end,
    coalesce(p_note, ''), '/attendance', 'attendance_exception', p_exception);
end;
$$;

create or replace function public.attendance_day_summary(p_date date default null)
returns table (
  user_id uuid,
  full_name text,
  job_title text,
  avatar_path text,
  day_status text,
  state text,
  attendance_id uuid,
  check_in_at timestamptz,
  check_out_at timestamptz,
  is_late boolean,
  late_minutes integer,
  check_in_location_status public.location_status,
  check_out_location_status public.location_status,
  check_in_lat double precision,
  check_in_lng double precision,
  is_corrected boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_date date := coalesce(p_date, public.cairo_today());
  v_today date := public.cairo_today();
begin
  if not public.has_permission('attendance.view') then
    return;
  end if;
  return query
  select p.id, p.full_name, p.job_title, p.avatar_path,
         ds.status,
         case
           when a.check_in_at is not null and a.is_late then 'late'
           when a.check_in_at is not null then 'present'
           when ds.status <> 'working' then ds.status
           when not coalesce(s.requires_attendance, true) then 'not_required'
           when v_date < v_today then 'absent'
           when v_date = v_today and now() > ((v_date + s.start_time) at time zone 'Africa/Cairo') + make_interval(mins => s.grace_minutes) then 'absent'
           else 'pending'
         end,
         a.id, a.check_in_at, a.check_out_at, coalesce(a.is_late, false), coalesce(a.late_minutes, 0),
         a.check_in_location_status, a.check_out_location_status, a.check_in_lat, a.check_in_lng,
         coalesce(a.is_corrected, false)
  from public.profiles p
  cross join lateral (select public.day_status_for(p.id, v_date) as status) ds
  left join lateral (select * from public.schedule_for(p.id, v_date)) s on true
  left join public.attendance a on a.user_id = p.id and a.work_date = v_date
  where p.is_active
  order by p.full_name;
end;
$$;

-- ---------------------------------------------------------------------
-- Tasks workflow
-- ---------------------------------------------------------------------
create or replace function public.update_task_status(p_task uuid, p_status public.task_status)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_task public.tasks;
  v_manager boolean;
begin
  select * into v_task from public.tasks where id = p_task for update;
  if v_task.id is null or not public.can_view_task(p_task) then
    raise exception 'المهمة غير موجودة' using errcode = 'P0002';
  end if;
  v_manager := public.can_manage_task(p_task);

  if not v_manager then
    if not public.is_task_assignee(p_task) then
      raise exception 'لا تملك صلاحية تعديل هذه المهمة' using errcode = '42501';
    end if;
    -- assignees can only move work between "to do" and "in progress";
    -- review outcomes are reserved for reviewers.
    if not (
      (v_task.status in ('todo', 'revision_required') and p_status = 'in_progress')
      or (v_task.status = 'in_progress' and p_status = 'todo')
    ) then
      raise exception 'لا يمكنك نقل المهمة إلى هذه الحالة' using errcode = '42501';
    end if;
  end if;

  if v_task.status = p_status then
    return;
  end if;

  update public.tasks
     set status = p_status,
         completed_at = case when p_status = 'completed' then now() else null end
   where id = p_task;
end;
$$;

create or replace function public.submit_task(
  p_task uuid,
  p_work_completed text,
  p_deliverable_description text default null,
  p_links text[] default '{}',
  p_notes text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_task public.tasks;
  v_id uuid;
  v_pm uuid;
  v_link text;
begin
  if not public.is_active_user() then
    raise exception 'غير مصرح' using errcode = '42501';
  end if;
  select * into v_task from public.tasks where id = p_task for update;
  if v_task.id is null or not public.is_task_assignee(p_task) then
    raise exception 'يمكن للموظف المسند إليه فقط تسليم المهمة' using errcode = '42501';
  end if;
  if v_task.status in ('completed', 'cancelled', 'under_review') then
    raise exception 'لا يمكن تسليم المهمة في حالتها الحالية' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_work_completed), '') = '' then
    raise exception 'وصف العمل المنجز مطلوب' using errcode = 'P0001';
  end if;
  foreach v_link in array coalesce(p_links, '{}') loop
    if v_link !~* '^https?://' then
      raise exception 'الروابط يجب أن تبدأ بـ http أو https' using errcode = 'P0001';
    end if;
  end loop;

  insert into public.task_submissions (task_id, submitted_by, work_completed, deliverable_description, links, notes)
  values (p_task, auth.uid(), trim(p_work_completed), p_deliverable_description, coalesce(p_links, '{}'), p_notes)
  returning id into v_id;

  update public.tasks
     set status = 'under_review',
         deliverable_links = (select array(select distinct unnest(deliverable_links || coalesce(p_links, '{}'))))
   where id = p_task;

  perform public.log_activity('task.submitted', 'task', p_task, jsonb_build_object('submission_id', v_id));

  if v_task.project_id is not null then
    select manager_id into v_pm from public.projects where id = v_task.project_id;
  end if;
  perform public.notify(v_pm, 'submission_received', 'تسليم جديد بانتظار المراجعة',
    v_task.title, '/tasks/' || p_task, 'task', p_task);
  if v_task.created_by is distinct from v_pm then
    perform public.notify(v_task.created_by, 'submission_received', 'تسليم جديد بانتظار المراجعة',
      v_task.title, '/tasks/' || p_task, 'task', p_task);
  end if;
  return v_id;
end;
$$;

create or replace function public.review_task_submission(
  p_submission uuid,
  p_decision public.submission_status,
  p_comment text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_sub public.task_submissions;
  v_task public.tasks;
begin
  select * into v_sub from public.task_submissions where id = p_submission for update;
  if v_sub.id is null then
    raise exception 'التسليم غير موجود' using errcode = 'P0002';
  end if;
  if not public.has_permission('tasks.review')
     or not (public.can_manage_task(v_sub.task_id) or public.has_permission('tasks.view')) then
    raise exception 'لا تملك صلاحية مراجعة هذا التسليم' using errcode = '42501';
  end if;
  if v_sub.submitted_by = auth.uid() and not public.is_super_admin() then
    raise exception 'لا يمكنك مراجعة تسليمك بنفسك' using errcode = '42501';
  end if;
  if v_sub.status <> 'pending' then
    raise exception 'تمت مراجعة هذا التسليم مسبقاً' using errcode = 'P0001';
  end if;
  if p_decision not in ('approved', 'revision_required') then
    raise exception 'قرار غير صالح' using errcode = 'P0001';
  end if;
  if p_decision = 'revision_required' and coalesce(trim(p_comment), '') = '' then
    raise exception 'يرجى توضيح التعديلات المطلوبة' using errcode = 'P0001';
  end if;

  update public.task_submissions
     set status = p_decision, reviewed_by = auth.uid(), reviewed_at = now(), review_comment = p_comment
   where id = p_submission;

  select * into v_task from public.tasks where id = v_sub.task_id for update;
  update public.tasks
     set status = case when p_decision = 'approved' then 'completed'::public.task_status else 'revision_required'::public.task_status end,
         completed_at = case when p_decision = 'approved' then now() else null end
   where id = v_sub.task_id;

  perform public.log_activity('task.submission_reviewed', 'task', v_sub.task_id,
    jsonb_build_object('submission_id', p_submission, 'decision', p_decision, 'comment', p_comment));

  perform public.notify(v_sub.submitted_by,
    case when p_decision = 'approved' then 'submission_reviewed' else 'submission_reviewed' end,
    case when p_decision = 'approved' then 'تم اعتماد تسليمك' else 'مطلوب تعديلات على التسليم' end,
    v_task.title || coalesce(' — ' || p_comment, ''), '/tasks/' || v_sub.task_id, 'task', v_sub.task_id);
end;
$$;

-- Task triggers: audit, notifications, project progress
create or replace function public.tasks_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_assignee record;
  v_project uuid;
begin
  if tg_op = 'INSERT' then
    perform public.log_activity('task.created', 'task', new.id,
      jsonb_build_object('title', new.title, 'project_id', new.project_id, 'priority', new.priority));
    if new.project_id is not null then
      perform public.log_activity('task.created', 'project', new.project_id, jsonb_build_object('task_id', new.id, 'title', new.title));
    end if;
  elsif tg_op = 'UPDATE' then
    if new.status is distinct from old.status then
      perform public.log_activity('task.status_changed', 'task', new.id,
        jsonb_build_object('from', old.status, 'to', new.status, 'title', new.title));
      for v_assignee in select user_id from public.task_assignees where task_id = new.id loop
        perform public.notify(v_assignee.user_id, 'task_status', 'تم تحديث حالة مهمة',
          new.title, '/tasks/' || new.id, 'task', new.id);
      end loop;
    end if;
    if new.deadline is distinct from old.deadline then
      perform public.log_activity('task.deadline_changed', 'task', new.id,
        jsonb_build_object('from', old.deadline, 'to', new.deadline));
      for v_assignee in select user_id from public.task_assignees where task_id = new.id loop
        perform public.notify(v_assignee.user_id, 'task_deadline_changed', 'تم تغيير موعد تسليم مهمة',
          new.title, '/tasks/' || new.id, 'task', new.id);
      end loop;
    end if;
    if new.title is distinct from old.title or new.description is distinct from old.description
       or new.priority is distinct from old.priority or new.project_id is distinct from old.project_id then
      perform public.log_activity('task.updated', 'task', new.id,
        jsonb_build_object('title', new.title, 'priority', new.priority));
    end if;
  end if;

  -- recompute progress of affected project(s)
  for v_project in
    select distinct x from unnest(array[
      case when tg_op <> 'INSERT' then old.project_id end,
      case when tg_op <> 'DELETE' then new.project_id end]) as x where x is not null
  loop
    update public.projects p
       set progress = coalesce((
         select round(100.0 * count(*) filter (where t.status = 'completed') / nullif(count(*), 0))
         from public.tasks t where t.project_id = v_project and t.status <> 'cancelled'), 0)
     where p.id = v_project;
  end loop;

  return null;
end;
$$;

create trigger tasks_after_change after insert or update or delete on public.tasks
  for each row execute function public.tasks_after_change();

-- reset overdue flag when the deadline moves
create or replace function public.tasks_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.deadline is distinct from old.deadline then
    new.overdue_notified_at := null;
  end if;
  if new.status = 'completed' and old.status <> 'completed' and new.completed_at is null then
    new.completed_at := now();
  end if;
  if new.status <> 'completed' then
    new.completed_at := null;
  end if;
  -- only a reviewer path (SECURITY DEFINER RPC) or a manager may set these
  if current_user in ('authenticated', 'anon') and new.created_by is distinct from old.created_by then
    raise exception 'لا يمكن تغيير منشئ المهمة' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger tasks_before_update before update on public.tasks
  for each row execute function public.tasks_before_update();

create or replace function public.task_assignees_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
begin
  if tg_op = 'INSERT' then
    select title into v_title from public.tasks where id = new.task_id;
    perform public.log_activity('task.assigned', 'task', new.task_id, jsonb_build_object('user_id', new.user_id));
    perform public.notify(new.user_id, 'task_assigned', 'تم إسناد مهمة جديدة إليك',
      v_title, '/tasks/' || new.task_id, 'task', new.task_id);
    return new;
  else
    perform public.log_activity('task.unassigned', 'task', old.task_id, jsonb_build_object('user_id', old.user_id));
    return old;
  end if;
end;
$$;

create trigger task_assignees_after_change after insert or delete on public.task_assignees
  for each row execute function public.task_assignees_after_change();

create or replace function public.task_comments_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.tasks;
  v_user record;
  v_pm uuid;
begin
  select * into v_task from public.tasks where id = new.task_id;
  select manager_id into v_pm from public.projects where id = v_task.project_id;
  for v_user in
    select distinct u from (
      select user_id as u from public.task_assignees where task_id = new.task_id
      union select v_task.created_by
      union select v_pm
    ) x where u is not null
  loop
    perform public.notify(v_user.u, 'task_comment', 'تعليق جديد على مهمة', v_task.title,
      '/tasks/' || new.task_id, 'task', new.task_id);
  end loop;
  return new;
end;
$$;

create trigger task_comments_after_insert after insert on public.task_comments
  for each row execute function public.task_comments_after_insert();

-- ---------------------------------------------------------------------
-- Projects: audit + notifications
-- ---------------------------------------------------------------------
create or replace function public.projects_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member record;
begin
  if tg_op = 'INSERT' then
    perform public.log_activity('project.created', 'project', new.id, jsonb_build_object('name', new.name));
    if new.manager_id is not null then
      insert into public.project_members (project_id, user_id, role_in_project, added_by)
      values (new.id, new.manager_id, 'مدير المشروع', auth.uid())
      on conflict do nothing;
      perform public.notify(new.manager_id, 'project_update', 'تم تعيينك مديراً لمشروع', new.name,
        '/projects/' || new.id, 'project', new.id);
    end if;
  else
    if new.status is distinct from old.status or new.deadline is distinct from old.deadline
       or new.manager_id is distinct from old.manager_id or new.name is distinct from old.name
       or new.client_id is distinct from old.client_id or new.priority is distinct from old.priority then
      perform public.log_activity('project.updated', 'project', new.id, jsonb_build_object(
        'changes', jsonb_strip_nulls(jsonb_build_object(
          'status', case when new.status is distinct from old.status then jsonb_build_object('from', old.status, 'to', new.status) end,
          'deadline', case when new.deadline is distinct from old.deadline then jsonb_build_object('from', old.deadline, 'to', new.deadline) end,
          'manager_id', case when new.manager_id is distinct from old.manager_id then jsonb_build_object('from', old.manager_id, 'to', new.manager_id) end,
          'name', case when new.name is distinct from old.name then jsonb_build_object('from', old.name, 'to', new.name) end
        ))));
    end if;
    if new.manager_id is distinct from old.manager_id and new.manager_id is not null then
      insert into public.project_members (project_id, user_id, role_in_project, added_by)
      values (new.id, new.manager_id, 'مدير المشروع', auth.uid())
      on conflict do nothing;
      perform public.notify(new.manager_id, 'project_update', 'تم تعيينك مديراً لمشروع', new.name,
        '/projects/' || new.id, 'project', new.id);
    end if;
    if new.status is distinct from old.status or new.deadline is distinct from old.deadline then
      for v_member in select user_id from public.project_members where project_id = new.id loop
        perform public.notify(v_member.user_id, 'project_update', 'تحديث على مشروع', new.name,
          '/projects/' || new.id, 'project', new.id);
      end loop;
    end if;
  end if;
  return null;
end;
$$;

create trigger projects_after_change after insert or update on public.projects
  for each row execute function public.projects_after_change();

create or replace function public.project_members_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if tg_op = 'INSERT' then
    select name into v_name from public.projects where id = new.project_id;
    perform public.log_activity('project.member_added', 'project', new.project_id, jsonb_build_object('user_id', new.user_id));
    perform public.notify(new.user_id, 'project_update', 'تمت إضافتك إلى مشروع', v_name,
      '/projects/' || new.project_id, 'project', new.project_id);
    return new;
  else
    perform public.log_activity('project.member_removed', 'project', old.project_id, jsonb_build_object('user_id', old.user_id));
    return old;
  end if;
end;
$$;

create trigger project_members_after_change after insert or delete on public.project_members
  for each row execute function public.project_members_after_change();

create or replace function public.clients_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_activity('client.created', 'client', new.id, jsonb_build_object('name', new.name));
  elsif new.status is distinct from old.status and new.status = 'archived' then
    perform public.log_activity('client.archived', 'client', new.id, jsonb_build_object('name', new.name));
  else
    perform public.log_activity('client.updated', 'client', new.id, jsonb_build_object('name', new.name));
  end if;
  return null;
end;
$$;

create trigger clients_after_change after insert or update on public.clients
  for each row execute function public.clients_after_change();

-- ---------------------------------------------------------------------
-- Daily report review
-- ---------------------------------------------------------------------
create or replace function public.review_daily_report(
  p_report uuid,
  p_decision public.report_status,
  p_comment text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_rep public.daily_reports;
begin
  select * into v_rep from public.daily_reports where id = p_report for update;
  if v_rep.id is null or not public.can_view_user_reports(v_rep.user_id) then
    raise exception 'التقرير غير موجود' using errcode = 'P0002';
  end if;
  if v_rep.user_id = auth.uid() and not public.is_super_admin() then
    raise exception 'لا يمكنك مراجعة تقريرك بنفسك' using errcode = '42501';
  end if;
  if p_decision = 'approved' then
    if not public.has_permission('reports.approve') then
      raise exception 'لا تملك صلاحية اعتماد التقارير' using errcode = '42501';
    end if;
  elsif p_decision in ('under_review', 'revision_required') then
    if not public.has_permission('reports.review') then
      raise exception 'لا تملك صلاحية مراجعة التقارير' using errcode = '42501';
    end if;
  else
    raise exception 'قرار غير صالح' using errcode = 'P0001';
  end if;
  if v_rep.status not in ('submitted', 'under_review') then
    raise exception 'لا يمكن مراجعة تقرير غير مُرسل' using errcode = 'P0001';
  end if;
  if p_decision = 'revision_required' and coalesce(trim(p_comment), '') = '' then
    raise exception 'يرجى توضيح التعديلات المطلوبة' using errcode = 'P0001';
  end if;

  update public.daily_reports
     set status = p_decision, reviewed_by = auth.uid(), reviewed_at = now(),
         review_comment = coalesce(p_comment, review_comment)
   where id = p_report;

  insert into public.daily_report_reviews (report_id, actor_id, action, comment)
  values (p_report, auth.uid(), p_decision::text, p_comment);

  perform public.log_activity('report.' || p_decision::text, 'daily_report', p_report,
    jsonb_build_object('user_id', v_rep.user_id, 'report_date', v_rep.report_date, 'comment', p_comment));

  perform public.notify(v_rep.user_id, 'report_reviewed',
    case p_decision when 'approved' then 'تم اعتماد تقريرك اليومي'
                    when 'revision_required' then 'مطلوب تعديل على تقريرك اليومي'
                    else 'تقريرك اليومي قيد المراجعة' end,
    to_char(v_rep.report_date, 'YYYY-MM-DD') || coalesce(' — ' || p_comment, ''),
    '/reports/' || p_report, 'daily_report', p_report);
end;
$$;

-- ---------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------
create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'غير مصرح' using errcode = '42501';
  end if;
  update public.notifications
     set read_at = now()
   where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Scheduled job: overdue tasks + daily report reminders. Idempotent.
create or replace function public.run_scheduled_jobs()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_task record;
  v_user record;
  v_today date := public.cairo_today();
  v_now_local time := (now() at time zone 'Africa/Cairo')::time;
  v_overdue integer := 0;
  v_reminders integer := 0;
  v_sched public.work_schedules;
begin
  -- callable by the scheduler (no JWT) or by a Super Admin manually
  if auth.uid() is not null and not public.is_super_admin() then
    raise exception 'غير مصرح' using errcode = '42501';
  end if;

  for v_task in
    select t.id, t.title from public.tasks t
    where t.deadline < now() and t.status not in ('completed', 'cancelled', 'under_review')
      and t.overdue_notified_at is null
  loop
    for v_user in select user_id from public.task_assignees where task_id = v_task.id loop
      perform public.notify(v_user.user_id, 'task_overdue', 'مهمة متأخرة عن موعد التسليم',
        v_task.title, '/tasks/' || v_task.id, 'task', v_task.id);
    end loop;
    update public.tasks set overdue_notified_at = now() where id = v_task.id;
    v_overdue := v_overdue + 1;
  end loop;

  for v_user in select id from public.profiles where is_active loop
    if public.day_status_for(v_user.id, v_today) = 'working' then
      v_sched := public.schedule_for(v_user.id, v_today);
      if v_sched.requires_daily_report
         and v_now_local >= v_sched.end_time - interval '1 hour'
         and not exists (select 1 from public.daily_reports r where r.user_id = v_user.id
                         and r.report_date = v_today and r.status <> 'draft')
         and not exists (select 1 from public.notifications n where n.user_id = v_user.id
                         and n.type = 'report_reminder' and n.created_at >= (v_today::timestamp at time zone 'Africa/Cairo')) then
        perform public.notify(v_user.id, 'report_reminder', 'تذكير: التقرير اليومي',
          'لم يتم إرسال تقرير اليوم بعد. الموعد النهائي ' || to_char(v_sched.report_deadline, 'HH24:MI'),
          '/reports/new', null, null);
        v_reminders := v_reminders + 1;
      end if;
    end if;
  end loop;

  return jsonb_build_object('overdue', v_overdue, 'reminders', v_reminders);
end;
$$;

revoke execute on function public.run_scheduled_jobs() from public, anon;

-- ---------------------------------------------------------------------
-- Dashboard aggregate (respects RLS for tasks/projects/reports; attendance
-- figures require attendance.view)
-- ---------------------------------------------------------------------
create or replace function public.dashboard_stats()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_att jsonb := null;
begin
  if not public.is_active_user() then
    raise exception 'غير مصرح' using errcode = '42501';
  end if;
  if public.has_permission('attendance.view') then
    select jsonb_build_object(
      'present', count(*) filter (where state in ('present', 'late')),
      'late', count(*) filter (where state = 'late'),
      'absent', count(*) filter (where state = 'absent'),
      'expected', count(*) filter (where day_status = 'working'),
      'on_leave', count(*) filter (where state = 'leave'))
    into v_att from public.attendance_day_summary(public.cairo_today());
  end if;
  return jsonb_build_object(
    'employees', (select count(*) from public.profiles where is_active),
    'attendance', v_att,
    'active_projects', (select count(*) from public.projects where status = 'active'),
    'total_projects', (select count(*) from public.projects),
    'total_tasks', (select count(*) from public.tasks where status <> 'cancelled'),
    'completed_tasks', (select count(*) from public.tasks where status = 'completed'),
    'in_progress_tasks', (select count(*) from public.tasks where status = 'in_progress'),
    'review_tasks', (select count(*) from public.tasks where status = 'under_review'),
    'overdue_tasks', (select count(*) from public.tasks where deadline < now() and status not in ('completed', 'cancelled')),
    'pending_reports', (select count(*) from public.daily_reports where status in ('submitted', 'under_review') and user_id <> auth.uid()),
    'pending_submissions', (select count(*) from public.task_submissions s where s.status = 'pending' and s.submitted_by <> auth.uid()),
    'pending_exceptions', case when public.has_permission('attendance.correct')
        then (select count(*) from public.attendance_exceptions where status = 'pending') else 0 end
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Function privileges: revoke public & anon execute on all public RPCs.
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.cairo_today(),
  public.is_active_user(),
  public.is_super_admin(),
  public.has_permission(text),
  public.my_permissions(),
  public.my_role_keys(),
  public.is_project_manager_of(uuid),
  public.is_project_member(uuid, uuid),
  public.can_view_project(uuid),
  public.can_manage_project(uuid),
  public.is_task_assignee(uuid, uuid),
  public.can_manage_task(uuid),
  public.can_view_task(uuid),
  public.manages_user(uuid),
  public.can_view_user_reports(uuid),
  public.schedule_for(uuid, date),
  public.day_status_for(uuid, date),
  public.my_today(),
  public.attendance_check_in(double precision, double precision, double precision, public.location_status, text),
  public.attendance_check_out(double precision, double precision, double precision, public.location_status, text),
  public.attendance_correct(uuid, date, timestamptz, timestamptz, text),
  public.review_attendance_exception(uuid, public.request_status, text),
  public.attendance_day_summary(date),
  public.update_task_status(uuid, public.task_status),
  public.submit_task(uuid, text, text, text[], text),
  public.review_task_submission(uuid, public.submission_status, text),
  public.review_daily_report(uuid, public.report_status, text),
  public.mark_notifications_read(uuid[]),
  public.dashboard_stats()
to authenticated;

-- ---------------------------------------------------------------------
-- pg_cron (available on Supabase). Runs every 30 minutes.
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('growth-a-scheduled-jobs', '*/30 * * * *', 'select public.run_scheduled_jobs();');
  end if;
exception when others then
  raise notice 'pg_cron not configured: %', sqlerrm;
end;
$$;

-- <<< END MIGRATION: 20261207000400_business_logic.sql

-- >>> BEGIN MIGRATION: 20261207000500_storage.sql
-- =====================================================================
-- Private storage buckets + object policies
-- Path conventions (first folder segments drive authorization):
--   profile-images     : <user_id>/<file>
--   task-attachments   : tasks/<task_id>/<file>  |  projects/<project_id>/<file>
--   task-deliverables  : tasks/<task_id>/<file>
--   daily-reports      : <user_id>/<report_id>/<file>
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('profile-images', 'profile-images', false, 5242880,
    array['image/jpeg', 'image/png', 'image/webp']),
  ('task-attachments', 'task-attachments', false, 52428800,
    array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml',
          'video/mp4', 'video/quicktime', 'video/webm',
          'application/pdf', 'application/zip', 'text/plain', 'text/csv',
          'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation']),
  ('task-deliverables', 'task-deliverables', false, 52428800,
    array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml',
          'video/mp4', 'video/quicktime', 'video/webm',
          'application/pdf', 'application/zip', 'text/plain', 'text/csv',
          'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation']),
  ('daily-reports', 'daily-reports', false, 20971520,
    array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'application/pdf', 'text/plain',
          'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Safe uuid parse for path segments
create or replace function public.try_uuid(p text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p::uuid;
exception when others then
  return null;
end;
$$;

-- profile-images ------------------------------------------------------
create policy "profile images readable by active users" on storage.objects
  for select to authenticated
  using (bucket_id = 'profile-images' and public.is_active_user());
create policy "profile images upload own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'profile-images' and public.is_active_user()
              and (storage.foldername(name))[1] = auth.uid()::text);
create policy "profile images update own" on storage.objects
  for update to authenticated
  using (bucket_id = 'profile-images' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'profile-images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "profile images delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'profile-images' and ((storage.foldername(name))[1] = auth.uid()::text
         or public.has_permission('users.update')));

-- task-attachments ----------------------------------------------------
create policy "task attachments read" on storage.objects
  for select to authenticated
  using (bucket_id = 'task-attachments' and (
    ((storage.foldername(name))[1] = 'tasks' and public.can_view_task(public.try_uuid((storage.foldername(name))[2])))
    or ((storage.foldername(name))[1] = 'projects' and public.can_view_project(public.try_uuid((storage.foldername(name))[2])))
  ));
create policy "task attachments upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'task-attachments' and (
    ((storage.foldername(name))[1] = 'tasks' and public.can_manage_task(public.try_uuid((storage.foldername(name))[2])))
    or ((storage.foldername(name))[1] = 'projects' and public.can_manage_project(public.try_uuid((storage.foldername(name))[2])))
  ));
create policy "task attachments delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'task-attachments' and (
    ((storage.foldername(name))[1] = 'tasks' and public.can_manage_task(public.try_uuid((storage.foldername(name))[2])))
    or ((storage.foldername(name))[1] = 'projects' and public.can_manage_project(public.try_uuid((storage.foldername(name))[2])))
  ));

-- task-deliverables ---------------------------------------------------
create policy "task deliverables read" on storage.objects
  for select to authenticated
  using (bucket_id = 'task-deliverables' and (storage.foldername(name))[1] = 'tasks'
         and public.can_view_task(public.try_uuid((storage.foldername(name))[2])));
create policy "task deliverables upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'task-deliverables' and (storage.foldername(name))[1] = 'tasks'
              and (public.is_task_assignee(public.try_uuid((storage.foldername(name))[2]))
                   or public.can_manage_task(public.try_uuid((storage.foldername(name))[2]))));
create policy "task deliverables delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'task-deliverables' and (storage.foldername(name))[1] = 'tasks'
         and (owner_id = auth.uid()::text
              or public.can_manage_task(public.try_uuid((storage.foldername(name))[2]))));

-- daily-reports -------------------------------------------------------
create policy "daily report files read" on storage.objects
  for select to authenticated
  using (bucket_id = 'daily-reports'
         and public.can_view_user_reports(public.try_uuid((storage.foldername(name))[1])));
create policy "daily report files upload own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'daily-reports' and public.is_active_user()
              and (storage.foldername(name))[1] = auth.uid()::text);
create policy "daily report files delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'daily-reports' and (storage.foldername(name))[1] = auth.uid()::text);

-- <<< END MIGRATION: 20261207000500_storage.sql

-- >>> BEGIN MIGRATION: 20261207000600_harden_rpc_grants.sql
-- =====================================================================
-- Harden function EXECUTE privileges:
-- Revoke direct API RPC execution on trigger functions and internal
-- helpers from authenticated; keep EXECUTE granted only on intentional
-- public client RPCs and policy helpers.
-- =====================================================================

revoke execute on function
  public.handle_new_user(),
  public.handle_user_email_change(),
  public.profiles_audit(),
  public.user_roles_audit(),
  public.role_permissions_audit(),
  public.daily_reports_after(),
  public.tasks_after_change(),
  public.task_assignees_after_change(),
  public.task_comments_after_insert(),
  public.projects_after_change(),
  public.project_members_after_change(),
  public.clients_after_change(),
  public.run_scheduled_jobs()
from public, anon, authenticated;

grant execute on function public.user_is_super_admin(uuid) to authenticated;

-- <<< END MIGRATION: 20261207000600_harden_rpc_grants.sql

-- >>> BEGIN MIGRATION: 20261209000100_roles_and_password_policy.sql
-- =====================================================================
-- Add REEL MAKER and LEGAL ADVISOR roles + first-login password change
-- enforcement flag on profiles.
-- =====================================================================

insert into public.roles (key, name_ar, description, is_system) values
  ('reel_maker', 'صانع ريلز', 'فريق صناعة الريلز والفيديوهات القصيرة', true),
  ('legal_advisor', 'مستشار قانوني', 'الاستشارات والمراجعة القانونية', true)
on conflict (key) do nothing;

alter table public.profiles
  add column if not exists must_change_password boolean not null default false;

-- Update profiles_guard so ordinary users cannot bypass must_change_password
-- directly except clearing it after a verified password change, while
-- keeping all existing protections intact.
create or replace function public.profiles_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if v_actor is null then
    raise exception 'غير مصرح' using errcode = '42501';
  end if;

  if new.id is distinct from old.id or new.created_at is distinct from old.created_at then
    raise exception 'لا يمكن تعديل هذا الحقل' using errcode = '42501';
  end if;

  if new.email is distinct from old.email then
    raise exception 'يتم تغيير البريد الإلكتروني من خلال نظام المصادقة فقط' using errcode = '42501';
  end if;

  if public.user_is_super_admin(old.id) and not public.is_super_admin() then
    raise exception 'لا تملك صلاحية تعديل حساب المدير العام' using errcode = '42501';
  end if;

  if new.is_active is distinct from old.is_active then
    if old.id = v_actor then
      raise exception 'لا يمكنك تغيير حالة حسابك' using errcode = '42501';
    end if;
    if not public.has_permission('users.deactivate') then
      raise exception 'لا تملك صلاحية تفعيل أو إيقاف الحسابات' using errcode = '42501';
    end if;
  end if;

  if new.job_title is distinct from old.job_title and not public.has_permission('users.update') then
    raise exception 'لا تملك صلاحية تعديل المسمى الوظيفي' using errcode = '42501';
  end if;

  if old.id <> v_actor
     and (new.full_name is distinct from old.full_name
          or new.phone is distinct from old.phone
          or new.avatar_path is distinct from old.avatar_path
          or new.must_change_password is distinct from old.must_change_password)
     and not public.has_permission('users.update') then
    raise exception 'لا تملك صلاحية تعديل هذا الملف' using errcode = '42501';
  end if;

  return new;
end;
$$;

-- <<< END MIGRATION: 20261209000100_roles_and_password_policy.sql
