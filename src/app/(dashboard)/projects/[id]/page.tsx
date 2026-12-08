import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ExternalLink, Plus } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ProjectManageControls } from "@/components/projects/project-manage-controls";
import {
  ACTION_LABELS,
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  REPORT_STATUS_LABELS,
  TASK_STATUS_LABELS,
} from "@/lib/constants";
import { formatCairoDate, formatCairoDateTime } from "@/lib/utils";
import type {
  ActivityLog,
  Attachment,
  Client,
  DailyReport,
  Profile,
  Project,
  Task,
} from "@/lib/types";

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireSession();
  const { id } = await params;
  const supabase = await createSupabaseServerClient();

  const [
    projectRes,
    membersRes,
    tasksRes,
    attachmentsRes,
    logsRes,
    clientsRes,
    teamRes,
  ] = await Promise.all([
    supabase
      .from("projects")
      .select(
        "*, clients:client_id(id, name, company, contact_person, phone, email), manager:manager_id(id, full_name, job_title)",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("project_members")
      .select("user_id, role_in_project, profiles:user_id(id, full_name, job_title, email)")
      .eq("project_id", id),
    supabase
      .from("tasks")
      .select("*")
      .eq("project_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("attachments")
      .select("*")
      .eq("project_id", id)
      .is("task_id", null)
      .order("created_at", { ascending: false }),
    supabase
      .from("activity_logs")
      .select("*, profiles:actor_id(full_name)")
      .eq("entity_type", "project")
      .eq("entity_id", id)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase.from("clients").select("id, name").neq("status", "archived").order("name"),
    supabase
      .from("profiles")
      .select("id, full_name, job_title")
      .eq("is_active", true)
      .order("full_name"),
  ]);

  if (!projectRes.data) notFound();
  const project = projectRes.data as Project & {
    clients?: Client | null;
    manager?: Profile | null;
  };

  const members = (membersRes.data ?? []) as unknown as {
    user_id: string;
    role_in_project: string | null;
    profiles: Profile | null;
  }[];
  const memberIds = members.map((m) => m.user_id);

  // Relevant daily reports from project team members
  const { data: teamReportsData } =
    memberIds.length > 0
      ? await supabase
          .from("daily_reports")
          .select("*, profiles:user_id(full_name)")
          .in("user_id", memberIds)
          .neq("status", "draft")
          .order("report_date", { ascending: false })
          .limit(6)
      : { data: [] };

  const tasks = (tasksRes.data ?? []) as Task[];
  const deliverables = tasks.flatMap((t) =>
    (t.deliverable_links ?? []).map((link) => ({ task: t, link })),
  );
  const logs = (logsRes.data ?? []) as (ActivityLog & {
    profiles?: { full_name?: string } | null;
  })[];

  const canManageAll =
    ctx.roles.includes("super_admin") || ctx.permissions.has("projects.update");
  const canManage = canManageAll || project.manager_id === ctx.userId;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F3E2E] hover:underline"
        >
          <ArrowRight className="h-3.5 w-3.5" />
          <span>العودة للمشاريع</span>
        </Link>

        {canManage && (
          <Link href={`/tasks?project=${project.id}`}>
            <Button size="sm">
              <Plus className="h-3.5 w-3.5" />
              <span>إدارة مهام المشروع</span>
            </Button>
          </Link>
        )}
      </div>

      {/* Overview Card */}
      <Card>
        <CardContent className="p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-[#151515]">{project.name}</h1>
              <p className="mt-1 text-xs text-[#575B58]">
                مدير المشروع:{" "}
                <strong className="text-[#151515]">
                  {project.manager?.full_name || "غير محدد"}
                </strong>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone="neutral">{PRIORITY_LABELS[project.priority]}</Badge>
              <Badge
                tone={
                  project.status === "active"
                    ? "green"
                    : project.status === "completed"
                      ? "dark"
                      : "gold"
                }
              >
                {PROJECT_STATUS_LABELS[project.status]}
              </Badge>
            </div>
          </div>

          {project.description && (
            <p className="text-xs sm:text-sm text-[#575B58] whitespace-pre-wrap leading-relaxed">
              {project.description}
            </p>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-y border-[#EFECE2] py-4 text-xs">
            <div>
              <p className="text-[#575B58]">تاريخ البداية</p>
              <p className="mt-0.5 font-bold text-[#151515]">
                {formatCairoDate(project.start_date)}
              </p>
            </div>
            <div>
              <p className="text-[#575B58]">الموعد النهائي</p>
              <p className="mt-0.5 font-bold text-[#151515]">
                {formatCairoDate(project.deadline)}
              </p>
            </div>
            <div>
              <p className="text-[#575B58]">نسبة الإنجاز</p>
              <p className="mt-0.5 font-bold text-[#0F3E2E]">
                {project.progress}%
              </p>
            </div>
            <div>
              <p className="text-[#575B58]">عدد المهام</p>
              <p className="mt-0.5 font-bold text-[#151515]">{tasks.length}</p>
            </div>
          </div>

          <ProjectManageControls
            project={project}
            memberIds={memberIds}
            clients={(clientsRes.data ?? []) as Pick<Client, "id" | "name">[]}
            team={
              (teamRes.data ?? []) as Pick<
                Profile,
                "id" | "full_name" | "job_title"
              >[]
            }
            canManage={canManage}
            canAssignAnyManager={canManageAll}
            attachments={(attachmentsRes.data ?? []) as Attachment[]}
          />
        </CardContent>
      </Card>

      {/* Client Details + Project Team */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>بيانات العميل</CardTitle>
          </CardHeader>
          <CardContent className="text-xs space-y-2">
            {project.clients ? (
              <>
                <Link
                  href={`/clients/${project.clients.id}`}
                  className="text-sm font-bold text-[#0F3E2E] hover:underline"
                >
                  {project.clients.name}
                </Link>
                <p className="text-[#575B58]">
                  الشركة: {project.clients.company || "—"}
                </p>
                <p className="text-[#575B58]">
                  مسؤول التواصل: {project.clients.contact_person || "—"}
                </p>
                {project.clients.phone && (
                  <p className="text-[#575B58]">
                    الهاتف: <span dir="ltr">{project.clients.phone}</span>
                  </p>
                )}
              </>
            ) : (
              <p className="text-[#575B58]">مشروع داخلي غير مرتبط بعميل خارجي.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>أعضاء فريق المشروع ({members.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {members.length === 0 ? (
              <p className="text-xs text-[#575B58]">لم يتم إسناد أعضاء بعد.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {members.map((m) => (
                  <div
                    key={m.user_id}
                    className="rounded-lg border border-[#E2DDD0] bg-[#FAF8F3] px-3 py-2 text-xs"
                  >
                    <p className="font-bold text-[#151515]">
                      {m.profiles?.full_name || m.profiles?.email}
                    </p>
                    <p className="text-[11px] text-[#575B58]">
                      {m.role_in_project || m.profiles?.job_title || "عضو الفريق"}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Assigned Tasks */}
      <Card>
        <CardHeader>
          <CardTitle>مهام المشروع والمواعيد النهائية ({tasks.length})</CardTitle>
          <Link
            href={`/tasks?project=${project.id}`}
            className="text-xs font-semibold text-[#0F3E2E] hover:underline"
          >
            فتح في لوحة المهام ←
          </Link>
        </CardHeader>
        <CardContent>
          {tasks.length === 0 ? (
            <EmptyState
              title="لا توجد مهام ضمن هذا المشروع بعد"
              description="أضف المهام وأسندها لأعضاء الفريق لمتابعة التنفيذ."
            />
          ) : (
            <div className="divide-y divide-[#EFECE2]">
              {tasks.map((t) => (
                <Link
                  key={t.id}
                  href={`/tasks/${t.id}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 hover:bg-[#FAF8F3] px-2.5 rounded-lg"
                >
                  <div>
                    <p className="text-sm font-bold text-[#151515]">{t.title}</p>
                    <p className="text-xs text-[#575B58]">
                      التسليم: {formatCairoDateTime(t.deadline)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone="neutral">{PRIORITY_LABELS[t.priority]}</Badge>
                    <Badge
                      tone={
                        t.status === "completed"
                          ? "green"
                          : t.status === "revision_required"
                            ? "danger"
                            : "gold"
                      }
                    >
                      {TASK_STATUS_LABELS[t.status]}
                    </Badge>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Deliverables + Relevant Reports + Activity History */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>روابط التسليمات ({deliverables.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {deliverables.length === 0 ? (
              <p className="text-[#575B58]">لا توجد روابط مخرجات مسلمة بعد.</p>
            ) : (
              deliverables.map((d, idx) => (
                <a
                  key={`${d.task.id}-${idx}`}
                  href={d.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#EFECE2] bg-[#FAF8F3] px-3 py-2 hover:border-[#0F3E2E]"
                >
                  <span className="truncate font-semibold text-[#151515]">
                    {d.task.title}
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#0F3E2E]" />
                </a>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>تقارير أعضاء الفريق</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(teamReportsData ?? []).length === 0 ? (
              <p className="text-[#575B58]">لا توجد تقارير مرسلة بعد.</p>
            ) : (
              (
                teamReportsData as (DailyReport & {
                  profiles?: { full_name?: string } | null;
                })[]
              ).map((r) => (
                <Link
                  key={r.id}
                  href={`/reports/${r.id}`}
                  className="block rounded-lg border border-[#EFECE2] px-3 py-2 hover:bg-[#FAF8F3]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#151515]">
                      {r.profiles?.full_name || "عضو"}
                    </span>
                    <Badge tone="gold">{REPORT_STATUS_LABELS[r.status]}</Badge>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#575B58]">
                    {formatCairoDate(r.report_date)}
                  </p>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>سجل نشاط المشروع</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {logs.length === 0 ? (
              <p className="text-[#575B58]">لا يوجد سجل نشاط بعد.</p>
            ) : (
              logs.map((l) => (
                <div
                  key={l.id}
                  className="rounded-lg bg-[#FAF8F3] px-3 py-2 space-y-0.5"
                >
                  <p className="font-bold text-[#151515]">
                    {ACTION_LABELS[l.action] ?? l.action}
                  </p>
                  <p className="text-[11px] text-[#575B58]">
                    {l.profiles?.full_name || "النظام"} •{" "}
                    {formatCairoDateTime(l.created_at)}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
