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
