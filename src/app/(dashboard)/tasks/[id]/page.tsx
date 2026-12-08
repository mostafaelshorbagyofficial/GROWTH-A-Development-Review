import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { TaskDetailInteractive } from "@/components/tasks/task-detail-interactive";
import {
  ACTION_LABELS,
  PRIORITY_LABELS,
  TASK_STATUS_LABELS,
} from "@/lib/constants";
import { formatCairoDate, formatCairoDateTime } from "@/lib/utils";
import type {
  ActivityLog,
  Attachment,
  Profile,
  Task,
  TaskSubmission,
} from "@/lib/types";

export default async function TaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireSession();
  const { id } = await params;
  const supabase = await createSupabaseServerClient();

  const [
    taskRes,
    assigneesRes,
    attachmentsRes,
    submissionsRes,
    commentsRes,
    logsRes,
    teamRes,
  ] = await Promise.all([
    supabase
      .from("tasks")
      .select(
        "*, projects:project_id(id, name, manager_id), clients:client_id(id, name), creator:created_by(full_name)",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("task_assignees")
      .select("user_id, profiles:user_id(id, full_name, job_title)")
      .eq("task_id", id),
    supabase
      .from("attachments")
      .select("*")
      .eq("task_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("task_submissions")
      .select(
        "*, submitter:submitted_by(full_name), reviewer:reviewed_by(full_name)",
      )
      .eq("task_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("task_comments")
      .select("id, body, created_at, author:author_id(full_name)")
      .eq("task_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("activity_logs")
      .select("*, profiles:actor_id(full_name)")
      .eq("entity_type", "task")
      .eq("entity_id", id)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("profiles")
      .select("id, full_name, job_title")
      .eq("is_active", true)
      .order("full_name"),
  ]);

  if (!taskRes.data) notFound();
  const task = taskRes.data as Task & {
    projects?: { id: string; name: string; manager_id: string | null } | null;
    clients?: { id: string; name: string } | null;
    creator?: { full_name?: string } | null;
  };

  const assignees = (assigneesRes.data ?? []) as unknown as {
    user_id: string;
    profiles: Profile | null;
  }[];
  const assigneeIds = assignees.map((a) => a.user_id);
  const isAssignee = assigneeIds.includes(ctx.userId);

  let eligibleTeam = (teamRes.data ?? []) as Pick<
    Profile,
    "id" | "full_name" | "job_title"
  >[];
  const canManageAll =
    ctx.roles.includes("super_admin") || ctx.permissions.has("projects.update");

  if (!canManageAll && task.project_id) {
    const { data: pmRows } = await supabase
      .from("project_members")
      .select("user_id")
      .eq("project_id", task.project_id);
    const allowed = new Set((pmRows ?? []).map((r) => r.user_id));
    eligibleTeam = eligibleTeam.filter((u) => allowed.has(u.id));
  }

  const canManage =
    canManageAll ||
    (task.projects?.manager_id === ctx.userId) ||
    (task.created_by === ctx.userId && ctx.permissions.has("tasks.create"));

  const canReview =
    (ctx.roles.includes("super_admin") || ctx.permissions.has("tasks.review")) &&
    (canManage || ctx.permissions.has("tasks.view"));

  const logs = (logsRes.data ?? []) as (ActivityLog & {
    profiles?: { full_name?: string } | null;
  })[];

  return (
    <div className="space-y-6">
      <Link
        href="/tasks"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F3E2E] hover:underline"
      >
        <ArrowRight className="h-3.5 w-3.5" />
        <span>العودة للوحة المهام</span>
      </Link>

      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-[#151515]">{task.title}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#575B58]">
                {task.projects && (
                  <Link
                    href={`/projects/${task.projects.id}`}
                    className="font-semibold text-[#0F3E2E] hover:underline"
                  >
                    المشروع: {task.projects.name}
                  </Link>
                )}
                {task.clients && <span>• العميل: {task.clients.name}</span>}
                {task.creator?.full_name && (
                  <span>• أنشأها: {task.creator.full_name}</span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge
                tone={
                  task.priority === "urgent"
                    ? "danger"
                    : task.priority === "high"
                      ? "gold"
                      : "neutral"
                }
              >
                {PRIORITY_LABELS[task.priority]}
              </Badge>
              <Badge
                tone={
                  task.status === "completed"
                    ? "green"
                    : task.status === "revision_required"
                      ? "danger"
                      : "gold"
                }
              >
                {TASK_STATUS_LABELS[task.status]}
              </Badge>
            </div>
          </div>

          {task.description && (
            <p className="rounded-xl bg-[#FAF8F3] p-4 text-xs sm:text-sm text-[#151515] whitespace-pre-wrap leading-relaxed">
              {task.description}
            </p>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-[#EFECE2] pt-4 text-xs">
            <div>
              <p className="text-[#575B58]">تاريخ البدء</p>
              <p className="mt-0.5 font-bold text-[#151515]">
                {formatCairoDate(task.start_date)}
              </p>
            </div>
            <div>
              <p className="text-[#575B58]">الموعد النهائي</p>
              <p className="mt-0.5 font-bold text-[#151515]">
                {formatCairoDateTime(task.deadline)}
              </p>
            </div>
            <div>
              <p className="text-[#575B58]">تاريخ الإنجاز</p>
              <p className="mt-0.5 font-bold text-[#0F3E2E]">
                {formatCairoDateTime(task.completed_at)}
              </p>
            </div>
            <div>
              <p className="text-[#575B58]">المكلفون</p>
              <p className="mt-0.5 font-bold text-[#151515]">
                {assignees
                  .map((a) => a.profiles?.full_name)
                  .filter(Boolean)
                  .join("، ") || "غير مسندة"}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <TaskDetailInteractive
        task={task}
        assigneeIds={assigneeIds}
        eligibleTeam={eligibleTeam}
        attachments={(attachmentsRes.data ?? []) as Attachment[]}
        submissions={
          (submissionsRes.data ?? []) as (TaskSubmission & {
            submitter?: { full_name?: string } | null;
            reviewer?: { full_name?: string } | null;
          })[]
        }
        comments={
          (commentsRes.data ?? []) as {
            id: string;
            body: string;
            created_at: string;
            author?: { full_name?: string } | null;
          }[]
        }
        canManage={canManage}
        canReview={canReview}
        isAssignee={isAssignee}
        currentUserId={ctx.userId}
      />

      {/* Task Audit Trail */}
      <Card>
        <CardHeader>
          <CardTitle>سجل تاريخ المهمة</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {logs.length === 0 ? (
            <p className="text-[#575B58]">لا يوجد سجل تاريخي بعد.</p>
          ) : (
            logs.map((l) => (
              <div
                key={l.id}
                className="flex items-center justify-between rounded-lg bg-[#FAF8F3] px-3 py-2"
              >
                <span className="font-semibold text-[#151515]">
                  {ACTION_LABELS[l.action] ?? l.action}
                  {l.profiles?.full_name ? ` — ${l.profiles.full_name}` : ""}
                </span>
                <span className="text-[11px] text-[#575B58]">
                  {formatCairoDateTime(l.created_at)}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
