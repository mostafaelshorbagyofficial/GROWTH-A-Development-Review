import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  TasksBoardView,
  type TaskWithRelations,
} from "@/components/tasks/tasks-board-view";
import type { Client, Profile, Project, Task } from "@/lib/types";

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string }>;
}) {
  const ctx = await requireSession();
  const params = await searchParams;
  const supabase = await createSupabaseServerClient();

  const [
    tasksRes,
    assigneesRes,
    projectsRes,
    projectMembersRes,
    clientsRes,
    teamRes,
  ] = await Promise.all([
    supabase
      .from("tasks")
      .select("*, projects:project_id(id, name), clients:client_id(id, name)")
      .order("created_at", { ascending: false }),
    supabase
      .from("task_assignees")
      .select("task_id, user_id, profiles:user_id(id, full_name)"),
    supabase
      .from("projects")
      .select("id, name, client_id, manager_id")
      .neq("status", "cancelled")
      .order("name"),
    supabase.from("project_members").select("project_id, user_id"),
    supabase.from("clients").select("id, name").neq("status", "archived").order("name"),
    supabase
      .from("profiles")
      .select("id, full_name, job_title")
      .eq("is_active", true)
      .order("full_name"),
  ]);

  const assigneesByTask: Record<string, { id: string; full_name: string }[]> = {};
  for (const row of (assigneesRes.data ?? []) as unknown as {
    task_id: string;
    profiles: { id: string; full_name: string } | null;
  }[]) {
    if (row.profiles) {
      assigneesByTask[row.task_id] = assigneesByTask[row.task_id] ?? [];
      assigneesByTask[row.task_id].push(row.profiles);
    }
  }

  const projectMembersMap: Record<string, string[]> = {};
  for (const m of projectMembersRes.data ?? []) {
    projectMembersMap[m.project_id] = projectMembersMap[m.project_id] ?? [];
    projectMembersMap[m.project_id].push(m.user_id);
  }

  const enriched: TaskWithRelations[] = (
    (tasksRes.data ?? []) as (Task & {
      projects?: { id: string; name: string } | null;
      clients?: { id: string; name: string } | null;
    })[]
  ).map((t) => ({
    ...t,
    assignees: assigneesByTask[t.id] ?? [],
  }));

  const canCreate =
    ctx.roles.includes("super_admin") || ctx.permissions.has("tasks.create");
  const canManageAllProjects =
    ctx.roles.includes("super_admin") ||
    (ctx.permissions.has("projects.update") && ctx.permissions.has("tasks.view"));

  return (
    <TasksBoardView
      tasks={enriched}
      projects={
        (projectsRes.data ?? []) as Pick<
          Project,
          "id" | "name" | "client_id" | "manager_id"
        >[]
      }
      clients={(clientsRes.data ?? []) as Pick<Client, "id" | "name">[]}
      team={(teamRes.data ?? []) as Pick<Profile, "id" | "full_name" | "job_title">[]}
      projectMembersMap={projectMembersMap}
      canCreate={canCreate}
      canManageAllProjects={canManageAllProjects}
      currentUserId={ctx.userId}
      initialProjectFilter={params.project}
    />
  );
}
