import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  TeamManagementView,
  type TeamMemberRow,
} from "@/components/team/team-management-view";
import type { Profile, Role } from "@/lib/types";

export default async function TeamPage() {
  const ctx = await requireSession();
  const supabase = await createSupabaseServerClient();

  const [{ data: profiles }, { data: roles }, { data: userRoles }] =
    await Promise.all([
      supabase.from("profiles").select("*").order("full_name"),
      supabase.from("roles").select("*").order("created_at"),
      supabase.from("user_roles").select("user_id, roles:role_id(key)"),
    ]);

  const rolesByUser: Record<string, string[]> = {};
  for (const ur of (userRoles ?? []) as unknown as {
    user_id: string;
    roles: { key: string } | null;
  }[]) {
    if (ur.roles?.key) {
      rolesByUser[ur.user_id] = rolesByUser[ur.user_id] ?? [];
      rolesByUser[ur.user_id].push(ur.roles.key);
    }
  }

  const members: TeamMemberRow[] = ((profiles ?? []) as Profile[]).map((p) => ({
    ...p,
    role_keys: rolesByUser[p.id] ?? [],
  }));

  const isSuperAdmin = ctx.roles.includes("super_admin");

  return (
    <TeamManagementView
      members={members}
      roles={(roles ?? []) as Role[]}
      canCreate={isSuperAdmin || ctx.permissions.has("users.create")}
      canUpdate={isSuperAdmin || ctx.permissions.has("users.update")}
      canDeactivate={isSuperAdmin || ctx.permissions.has("users.deactivate")}
      isSuperAdmin={isSuperAdmin}
      currentUserId={ctx.userId}
    />
  );
}
