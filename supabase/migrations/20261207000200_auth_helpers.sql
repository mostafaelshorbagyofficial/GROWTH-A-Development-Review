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
