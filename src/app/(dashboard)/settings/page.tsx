import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SettingsConsole } from "@/components/settings/settings-console";
import type {
  ActivityLog,
  LeaveType,
  Permission,
  Profile,
  Role,
  WorkSchedule,
} from "@/lib/types";

export default async function SettingsPage() {
  const ctx = await requireSession();
  const supabase = await createSupabaseServerClient();

  const isSuperAdmin = ctx.roles.includes("super_admin");
  const canManageSchedules =
    isSuperAdmin || ctx.permissions.has("schedules.manage");
  const canManageSettings =
    isSuperAdmin || ctx.permissions.has("settings.manage");
  const canViewAudit = isSuperAdmin || ctx.permissions.has("audit.view");

  const [
    rolesRes,
    permsRes,
    rpRes,
    schedulesRes,
    empSchedRes,
    holidaysRes,
    leavesRes,
    employeesRes,
    notifRes,
    auditRes,
  ] = await Promise.all([
    supabase.from("roles").select("*").order("created_at"),
    supabase.from("permissions").select("*").order("category").order("key"),
    supabase.from("role_permissions").select("role_id, permission_id"),
    supabase.from("work_schedules").select("*").order("is_default", { ascending: false }),
    supabase
      .from("employee_schedules")
      .select("*, profiles:user_id(full_name), work_schedules:schedule_id(name)")
      .order("effective_from", { ascending: false }),
    supabase.from("holidays").select("*").order("holiday_date", { ascending: false }),
    supabase
      .from("employee_leaves")
      .select("*, profiles:user_id(full_name)")
      .order("start_date", { ascending: false })
      .limit(40),
    supabase
      .from("profiles")
      .select("id, full_name")
      .eq("is_active", true)
      .order("full_name"),
    supabase
      .from("app_settings")
      .select("value")
      .eq("key", "notifications")
      .maybeSingle(),
    canViewAudit
      ? supabase
          .from("activity_logs")
          .select("*, profiles:actor_id(full_name)")
          .order("created_at", { ascending: false })
          .limit(80)
      : Promise.resolve({ data: [] }),
  ]);

  return (
    <SettingsConsole
      isSuperAdmin={isSuperAdmin}
      canManageSchedules={canManageSchedules}
      canManageSettings={canManageSettings}
      canViewAudit={canViewAudit}
      roles={(rolesRes.data ?? []) as Role[]}
      permissions={(permsRes.data ?? []) as Permission[]}
      rolePermissions={rpRes.data ?? []}
      schedules={(schedulesRes.data ?? []) as WorkSchedule[]}
      employeeSchedules={empSchedRes.data ?? []}
      holidays={holidaysRes.data ?? []}
      leaves={
        (leavesRes.data ?? []) as {
          id: string;
          user_id: string;
          start_date: string;
          end_date: string;
          leave_type: LeaveType;
          notes: string | null;
          profiles?: { full_name?: string } | null;
        }[]
      }
      employees={(employeesRes.data ?? []) as Pick<Profile, "id" | "full_name">[]}
      notificationSettings={
        (notifRes.data?.value as Record<string, boolean> | undefined) ?? {}
      }
      auditLogs={
        (auditRes.data ?? []) as (ActivityLog & {
          profiles?: { full_name?: string } | null;
        })[]
      }
    />
  );
}
