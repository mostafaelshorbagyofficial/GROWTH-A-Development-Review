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
