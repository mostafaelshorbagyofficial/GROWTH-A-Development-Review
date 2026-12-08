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
