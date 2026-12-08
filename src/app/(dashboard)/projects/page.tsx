import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  ProjectsView,
  type ProjectWithRelations,
} from "@/components/projects/projects-view";
import type { Client, Profile } from "@/lib/types";

export default async function ProjectsPage() {
  const ctx = await requireSession();
  const supabase = await createSupabaseServerClient();

  const [{ data: projects }, { data: clients }, { data: team }] =
    await Promise.all([
      supabase
        .from("projects")
        .select(
          "*, clients:client_id(name), manager:manager_id(full_name)",
        )
        .order("updated_at", { ascending: false }),
      supabase
        .from("clients")
        .select("id, name")
        .neq("status", "archived")
        .order("name"),
      supabase
        .from("profiles")
        .select("id, full_name, job_title")
        .eq("is_active", true)
        .order("full_name"),
    ]);

  const canCreate =
    ctx.roles.includes("super_admin") || ctx.permissions.has("projects.create");
  const canAssignAnyManager =
    ctx.roles.includes("super_admin") || ctx.permissions.has("projects.update");

  return (
    <ProjectsView
      projects={(projects ?? []) as ProjectWithRelations[]}
      clients={(clients ?? []) as Pick<Client, "id" | "name">[]}
      team={(team ?? []) as Pick<Profile, "id" | "full_name" | "job_title">[]}
      canCreate={canCreate}
      canAssignAnyManager={canAssignAnyManager}
      currentUserId={ctx.userId}
    />
  );
}
