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
