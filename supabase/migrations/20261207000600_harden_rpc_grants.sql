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
