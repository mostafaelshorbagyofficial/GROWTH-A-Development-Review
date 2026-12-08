import Link from "next/link";
import {
  Users,
  UserCheck,
  Clock,
  UserX,
  FolderKanban,
  CheckSquare,
  AlertCircle,
  FileSpreadsheet,
  Bell,
  ArrowLeft,
  Shield,
} from "lucide-react";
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
import { AttendanceActionCard } from "@/components/attendance/attendance-action-card";
import {
  ACTION_LABELS,
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  REPORT_STATUS_LABELS,
  ROLE_LABELS,
  TASK_STATUS_LABELS,
} from "@/lib/constants";
import {
  formatCairoDate,
  formatCairoDateTime,
  getCairoDateString,
} from "@/lib/utils";
import type {
  ActivityLog,
  AttendanceRecord,
  DailyReport,
  NotificationItem,
  Project,
  Task,
} from "@/lib/types";

interface DashboardStatsPayload {
  employees: number;
  attendance: {
    present: number;
    late: number;
    absent: number;
    expected: number;
    on_leave: number;
  } | null;
  active_projects: number;
  total_projects: number;
  total_tasks: number;
  completed_tasks: number;
  in_progress_tasks: number;
  review_tasks: number;
  overdue_tasks: number;
  pending_reports: number;
  pending_submissions: number;
  pending_exceptions: number;
}

export default async function HomePage() {
  const ctx = await requireSession();
  const supabase = await createSupabaseServerClient();
  const todayStr = getCairoDateString();
  const renderTimestamp = new Date().getTime();

  const [
    todayMetaRes,
    todayAttRes,
    todayReportRes,
    myAssigneesRes,
    notificationsRes,
    statsRes,
    projectsRes,
    logsRes,
  ] = await Promise.all([
    supabase.rpc("my_today"),
    supabase
      .from("attendance")
      .select("*")
      .eq("user_id", ctx.userId)
      .eq("work_date", todayStr)
      .maybeSingle(),
    supabase
      .from("daily_reports")
      .select("*")
      .eq("user_id", ctx.userId)
      .eq("report_date", todayStr)
      .maybeSingle(),
    supabase
      .from("task_assignees")
      .select("task_id, tasks(*)")
      .eq("user_id", ctx.userId)
      .limit(10),
    supabase
      .from("notifications")
      .select("*")
      .eq("user_id", ctx.userId)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase.rpc("dashboard_stats"),
    supabase
      .from("projects")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(5),
    supabase
      .from("activity_logs")
      .select("*, profiles:actor_id(full_name)")
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const todayMeta = (todayMetaRes.data ?? {
    date: todayStr,
    day_status: "working",
    schedule: null,
  }) as {
    date: string;
    day_status: string;
    schedule: {
      name: string;
      start_time: string;
      end_time: string;
      grace_minutes: number;
    } | null;
  };

  const todayAttendance = (todayAttRes.data as AttendanceRecord | null) ?? null;
  const todayReport = (todayReportRes.data as DailyReport | null) ?? null;

  const myTasks = ((myAssigneesRes.data ?? []) as unknown as { tasks: Task | null }[])
    .map((r) => r.tasks)
    .filter((t): t is Task => Boolean(t && t.status !== "cancelled"));

  const upcomingDeadlines = [...myTasks]
    .filter((t) => t.deadline && t.status !== "completed")
    .sort((a, b) => new Date(a.deadline!).getTime() - new Date(b.deadline!).getTime())
    .slice(0, 5);

  const recentNotifications = (notificationsRes.data ?? []) as NotificationItem[];
  const stats = (statsRes.data ?? null) as DashboardStatsPayload | null;
  const projects = (projectsRes.data ?? []) as Project[];
  const recentLogs = (logsRes.data ?? []) as (ActivityLog & {
    profiles?: { full_name?: string } | null;
  })[];

  const isExecutive = ctx.tier === "super_admin" || ctx.tier === "management";
  const isPM = ctx.tier === "project_manager";

  return (
    <div className="space-y-7">
      {/* Welcome Banner */}
      <div className="rounded-2xl bg-[#0F3E2E] text-[#F8F6F0] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border border-[#16533e]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#D4AF57] px-2.5 py-0.5 text-xs font-bold text-[#151515]">
              <Shield className="h-3 w-3" />
              {ctx.roles.map((r) => ROLE_LABELS[r] ?? r).join(" • ") || "عضو الفريق"}
            </span>
            <span className="text-xs text-[#F8F6F0]/75">
              {formatCairoDate(new Date(), {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </span>
          </div>
          <h1 className="mt-2.5 text-xl sm:text-2xl font-bold">
            مرحباً، {ctx.profile.full_name || ctx.profile.email}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#F8F6F0]/80">
            {ctx.tier === "super_admin" &&
              "لوحة التحكم الكاملة للمدير العام — إشراف شامل على الموظفين، الصلاحيات، المشاريع والتقارير."}
            {ctx.tier === "management" &&
              "لوحة متابعة الإدارة — مؤشرات الحضور، أداء المشاريع، المهام المتأخرة والتقارير اليومية."}
            {ctx.tier === "project_manager" &&
              "لوحة مدير المشروع — متابعة مشاريعك المسندة، تسليمات الفريق، والمواعيد النهائية."}
            {ctx.tier === "employee" &&
              "بوابتك اليومية لتسجيل الحضور، متابعة مهامك، تسليم الأعمال، وإرسال التقرير اليومي."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/reports">
            <Button variant="gold" size="sm">
              <FileSpreadsheet className="h-4 w-4" />
              <span>
                {todayReport ? "تقرير اليوم" : "كتابة التقرير اليومي"}
              </span>
            </Button>
          </Link>
          {(isExecutive || isPM) && (
            <Link href="/tasks">
              <Button variant="outline" size="sm" className="bg-white/10 text-white border-white/20 hover:bg-white/20">
                <CheckSquare className="h-4 w-4" />
                <span>إدارة المهام</span>
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Super Admin / Management Company-wide KPIs */}
      {isExecutive && stats && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#151515]">
              مؤشرات الشركة الحية
            </h2>
            {ctx.tier === "super_admin" && (
              <Link
                href="/settings"
                className="text-xs font-semibold text-[#0F3E2E] hover:underline"
              >
                إعدادات النظام والصلاحيات ←
              </Link>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            <KpiCard
              label="إجمالي الموظفين النشطين"
              value={stats.employees}
              icon={<Users className="h-4 w-4 text-[#0F3E2E]" />}
            />
            <KpiCard
              label="حاضرون اليوم"
              value={stats.attendance?.present ?? 0}
              icon={<UserCheck className="h-4 w-4 text-[#0F3E2E]" />}
              tone="green"
            />
            <KpiCard
              label="متأخرون اليوم"
              value={stats.attendance?.late ?? 0}
              icon={<Clock className="h-4 w-4 text-[#7A5E18]" />}
              tone="gold"
            />
            <KpiCard
              label="غائبون اليوم"
              value={stats.attendance?.absent ?? 0}
              icon={<UserX className="h-4 w-4 text-[#9E2A2B]" />}
              tone={(stats.attendance?.absent ?? 0) > 0 ? "danger" : "neutral"}
            />
            <KpiCard
              label="المشاريع النشطة"
              value={stats.active_projects}
              sub={`من أصل ${stats.total_projects}`}
              icon={<FolderKanban className="h-4 w-4 text-[#0F3E2E]" />}
            />
            <KpiCard
              label="إجمالي المهام"
              value={stats.total_tasks}
              icon={<CheckSquare className="h-4 w-4 text-[#0F3E2E]" />}
            />
            <KpiCard
              label="المهام المكتملة"
              value={stats.completed_tasks}
              tone="green"
              icon={<CheckSquare className="h-4 w-4 text-[#0F3E2E]" />}
            />
            <KpiCard
              label="مهام متأخرة"
              value={stats.overdue_tasks}
              tone={stats.overdue_tasks > 0 ? "danger" : "neutral"}
              icon={<AlertCircle className="h-4 w-4 text-[#9E2A2B]" />}
            />
            <KpiCard
              label="تقارير بانتظار المراجعة"
              value={stats.pending_reports}
              tone={stats.pending_reports > 0 ? "gold" : "neutral"}
              icon={<FileSpreadsheet className="h-4 w-4 text-[#7A5E18]" />}
            />
            <KpiCard
              label="تسليمات مهام للمراجعة"
              value={stats.pending_submissions}
              tone={stats.pending_submissions > 0 ? "gold" : "neutral"}
              icon={<CheckSquare className="h-4 w-4 text-[#7A5E18]" />}
            />
          </div>
        </section>
      )}

      {/* Project Manager Scoped Summary */}
      {isPM && stats && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <KpiCard
            label="مشاريعي النشطة"
            value={stats.active_projects}
            icon={<FolderKanban className="h-4 w-4 text-[#0F3E2E]" />}
          />
          <KpiCard
            label="مهام قيد التنفيذ"
            value={stats.in_progress_tasks}
            icon={<CheckSquare className="h-4 w-4 text-[#0F3E2E]" />}
          />
          <KpiCard
            label="تسليمات بانتظار مراجعتك"
            value={stats.pending_submissions}
            tone={stats.pending_submissions > 0 ? "gold" : "neutral"}
            icon={<CheckSquare className="h-4 w-4 text-[#7A5E18]" />}
          />
          <KpiCard
            label="تقارير الفريق للمراجعة"
            value={stats.pending_reports}
            tone={stats.pending_reports > 0 ? "gold" : "neutral"}
            icon={<FileSpreadsheet className="h-4 w-4 text-[#7A5E18]" />}
          />
        </section>
      )}

      {/* Attendance + Today's Daily Report Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <AttendanceActionCard
            todayRecord={todayAttendance}
            dayStatus={todayMeta.day_status}
            scheduleInfo={todayMeta.schedule}
            compact
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>حالة التقرير اليومي</CardTitle>
            {todayReport ? (
              <Badge
                tone={
                  todayReport.status === "approved"
                    ? "green"
                    : todayReport.status === "revision_required"
                      ? "danger"
                      : "gold"
                }
              >
                {REPORT_STATUS_LABELS[todayReport.status]}
              </Badge>
            ) : (
              <Badge tone="neutral">لم يُرسل بعد</Badge>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            {todayReport ? (
              <>
                <p className="text-xs text-[#575B58] line-clamp-3">
                  {todayReport.accomplished || "مسودة بدون تفاصيل بعد"}
                </p>
                <Link href={`/reports/${todayReport.id}`} className="block">
                  <Button variant="outline" size="sm" className="w-full">
                    <span>عرض أو استكمال التقرير</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </>
            ) : (
              <>
                <p className="text-xs text-[#575B58] leading-relaxed">
                  يُسجّل كل عضو في الفريق ملخص إنجازاته اليومية، المهام غير المكتملة، المعوقات، وخطة الغد في نهاية يوم العمل.
                </p>
                <Link href="/reports" className="block">
                  <Button variant="primary" size="sm" className="w-full">
                    <span>بدء تقرير اليوم</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* My Tasks + Upcoming Deadlines + Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>مهامي المسندة</CardTitle>
            <Link
              href="/tasks"
              className="text-xs font-semibold text-[#0F3E2E] hover:underline"
            >
              عرض كل المهام ←
            </Link>
          </CardHeader>
          <CardContent>
            {myTasks.length === 0 ? (
              <EmptyState
                title="لا توجد مهام مسندة إليك حالياً"
                description="ستظهر هنا المهام المسندة إليك فور إضافتها من مدير المشروع أو الإدارة."
              />
            ) : (
              <div className="divide-y divide-[#EFECE2]">
                {myTasks.slice(0, 6).map((t) => (
                  <Link
                    key={t.id}
                    href={`/tasks/${t.id}`}
                    className="flex items-center justify-between gap-3 py-3 hover:bg-[#FAF8F3] px-2 rounded-lg transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#151515]">
                        {t.title}
                      </p>
                      <p className="text-xs text-[#575B58]">
                        الموعد النهائي: {formatCairoDate(t.deadline)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge
                        tone={
                          t.priority === "urgent"
                            ? "danger"
                            : t.priority === "high"
                              ? "gold"
                              : "neutral"
                        }
                      >
                        {PRIORITY_LABELS[t.priority]}
                      </Badge>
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

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>المواعيد النهائية القادمة</CardTitle>
            </CardHeader>
            <CardContent>
              {upcomingDeadlines.length === 0 ? (
                <p className="text-xs text-[#575B58]">
                  لا توجد مواعيد تسليم قريبة معلقة.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {upcomingDeadlines.map((t) => {
                    const overdue =
                      t.deadline && new Date(t.deadline).getTime() < renderTimestamp;
                    return (
                      <Link
                        key={t.id}
                        href={`/tasks/${t.id}`}
                        className="block rounded-lg border border-[#EFECE2] bg-[#FAF8F3] px-3 py-2 hover:border-[#D4AF57]"
                      >
                        <p className="truncate text-xs font-bold text-[#151515]">
                          {t.title}
                        </p>
                        <p
                          className={`mt-0.5 text-[11px] ${
                            overdue ? "text-[#9E2A2B] font-bold" : "text-[#575B58]"
                          }`}
                        >
                          {overdue ? "متأخرة — " : ""}
                          {formatCairoDateTime(t.deadline)}
                        </p>
                      </Link>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#0F3E2E]" />
                <CardTitle>أحدث الإشعارات</CardTitle>
              </div>
              <Link
                href="/notifications"
                className="text-xs font-semibold text-[#0F3E2E] hover:underline"
              >
                الكل
              </Link>
            </CardHeader>
            <CardContent>
              {recentNotifications.length === 0 ? (
                <p className="text-xs text-[#575B58]">لا توجد إشعارات جديدة.</p>
              ) : (
                <div className="space-y-2.5">
                  {recentNotifications.map((n) => (
                    <Link
                      key={n.id}
                      href={n.link || "/notifications"}
                      className="block rounded-lg border border-[#EFECE2] px-3 py-2 hover:bg-[#FAF8F3]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-[#151515] truncate">
                          {n.title}
                        </p>
                        {!n.read_at && (
                          <span className="h-2 w-2 rounded-full bg-[#D4AF57] shrink-0" />
                        )}
                      </div>
                      {n.body && (
                        <p className="mt-0.5 text-[11px] text-[#575B58] truncate">
                          {n.body}
                        </p>
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Project Performance & Team Activity (Management / PM) */}
      {(isExecutive || isPM) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>أداء المشاريع</CardTitle>
              <Link
                href="/projects"
                className="text-xs font-semibold text-[#0F3E2E] hover:underline"
              >
                كل المشاريع ←
              </Link>
            </CardHeader>
            <CardContent>
              {projects.length === 0 ? (
                <EmptyState
                  title="لا توجد مشاريع مسجلة بعد"
                  description="ابدأ بإضافة أول مشروع وربطه بالعميل وفريق العمل."
                />
              ) : (
                <div className="space-y-3.5">
                  {projects.map((p) => (
                    <Link
                      key={p.id}
                      href={`/projects/${p.id}`}
                      className="block rounded-xl border border-[#EFECE2] p-3.5 hover:border-[#0F3E2E]/40 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-[#151515] truncate">
                          {p.name}
                        </p>
                        <Badge
                          tone={
                            p.status === "active"
                              ? "green"
                              : p.status === "completed"
                                ? "dark"
                                : "gold"
                          }
                        >
                          {PROJECT_STATUS_LABELS[p.status]}
                        </Badge>
                      </div>
                      <div className="mt-2.5 flex items-center gap-3">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#EFECE2]">
                          <div
                            className="h-full rounded-full bg-[#0F3E2E]"
                            style={{ width: `${p.progress}%` }}
                          />
                        </div>
                        <span className="text-xs font-bold text-[#0F3E2E]">
                          {p.progress}%
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>نشاط الفريق الأخير</CardTitle>
            </CardHeader>
            <CardContent>
              {recentLogs.length === 0 ? (
                <p className="text-xs text-[#575B58]">لا توجد نشاطات مسجلة بعد.</p>
              ) : (
                <div className="space-y-2.5">
                  {recentLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between gap-3 rounded-lg bg-[#FAF8F3] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-[#151515]">
                          {ACTION_LABELS[log.action] ?? log.action}
                        </span>
                        {log.profiles?.full_name && (
                          <span className="text-[#575B58]">
                            {" "}
                            — {log.profiles.full_name}
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 text-[11px] text-[#575B58]">
                        {formatCairoDateTime(log.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon,
  tone = "neutral",
}: {
  label: string;
  value: number;
  sub?: string;
  icon?: React.ReactNode;
  tone?: "neutral" | "green" | "gold" | "danger";
}) {
  const ring =
    tone === "green"
      ? "border-[#0F3E2E]/25 bg-white"
      : tone === "gold"
        ? "border-[#D4AF57]/50 bg-[#FFFDF7]"
        : tone === "danger"
          ? "border-[#9E2A2B]/35 bg-[#FFF8F8]"
          : "border-[#E2DDD0] bg-white";

  return (
    <div className={`rounded-xl border p-4 ${ring}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#575B58]">{label}</span>
        {icon}
      </div>
      <p className="mt-2 text-2xl font-bold text-[#151515]">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-[#575B58]">{sub}</p>}
    </div>
  );
}
