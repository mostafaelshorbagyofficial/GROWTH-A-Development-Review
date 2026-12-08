import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DailyReportForm } from "@/components/reports/daily-report-form";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
} from "@/components/ui/card";
import { REPORT_STATUS_LABELS } from "@/lib/constants";
import {
  formatCairoDate,
  formatCairoDateTime,
  getCairoDateString,
} from "@/lib/utils";
import type { DailyReport } from "@/lib/types";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; date?: string; status?: string }>;
}) {
  const ctx = await requireSession();
  const params = await searchParams;
  const supabase = await createSupabaseServerClient();

  const todayStr = getCairoDateString();
  const selectedMonth =
    params.month && /^\d{4}-\d{2}$/.test(params.month)
      ? params.month
      : todayStr.slice(0, 7);
  const selectedDate =
    params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : "";
  const statusFilter = params.status || "all";

  const monthStart = `${selectedMonth}-01`;
  const [y, m] = selectedMonth.split("-").map(Number);
  const nextMonthDate = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);

  let reportsQuery = supabase
    .from("daily_reports")
    .select("*, profiles:user_id(full_name, job_title)")
    .order("report_date", { ascending: false });

  if (selectedDate) {
    reportsQuery = reportsQuery.eq("report_date", selectedDate);
  } else {
    reportsQuery = reportsQuery
      .gte("report_date", monthStart)
      .lt("report_date", nextMonthDate);
  }

  if (statusFilter !== "all") {
    reportsQuery = reportsQuery.eq("status", statusFilter);
  }

  const [{ data: todayReport }, { data: reportsData }] = await Promise.all([
    supabase
      .from("daily_reports")
      .select("*")
      .eq("user_id", ctx.userId)
      .eq("report_date", todayStr)
      .maybeSingle(),
    reportsQuery,
  ]);

  const { data: todayAttachments } = todayReport
    ? await supabase
        .from("daily_report_attachments")
        .select("id, storage_path, file_name, size_bytes")
        .eq("report_id", todayReport.id)
    : { data: [] };

  const reports = (reportsData ?? []) as (DailyReport & {
    profiles?: { full_name?: string; job_title?: string } | null;
  })[];

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-xl font-bold text-[#151515]">التقارير اليومية</h1>
        <p className="mt-1 text-xs text-[#575B58]">
          تقرير النشاط اليومي لكل عضو في الفريق، مع مسار المراجعة والاعتماد والتصفية اليومية والشهرية.
        </p>
      </div>

      <DailyReportForm
        initialReport={(todayReport as DailyReport | null) ?? null}
        reportDate={todayStr}
        userId={ctx.userId}
        attachments={todayAttachments ?? []}
      />

      <Card>
        <CardHeader className="flex-wrap">
          <CardTitle>أرشيف ومراجعة التقارير ({reports.length})</CardTitle>
          <form method="get" className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="month"
              name="month"
              defaultValue={selectedMonth}
              className="rounded-lg border border-[#E2DDD0] bg-white px-2.5 py-1"
            />
            <input
              type="date"
              name="date"
              defaultValue={selectedDate}
              className="rounded-lg border border-[#E2DDD0] bg-white px-2.5 py-1"
            />
            <select
              name="status"
              defaultValue={statusFilter}
              className="rounded-lg border border-[#E2DDD0] bg-white px-2.5 py-1"
            >
              <option value="all">كل الحالات</option>
              <option value="submitted">مُرسل</option>
              <option value="under_review">قيد المراجعة</option>
              <option value="approved">معتمد</option>
              <option value="revision_required">مطلوب تعديل</option>
              <option value="draft">مسودة</option>
            </select>
            <button
              type="submit"
              className="rounded-lg bg-[#0F3E2E] px-3 py-1.5 font-semibold text-[#F8F6F0] cursor-pointer"
            >
              تصفية
            </button>
          </form>
        </CardHeader>

        <CardContent>
          {reports.length === 0 ? (
            <EmptyState
              title="لا توجد تقارير مطابقة للفترة المحددة"
              description="عدّل الشهر أو اليوم أو حالة التقرير لعرض السجلات."
            />
          ) : (
            <div className="divide-y divide-[#EFECE2]">
              {reports.map((r) => (
                <Link
                  key={r.id}
                  href={`/reports/${r.id}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 hover:bg-[#FAF8F3] px-3 rounded-lg"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#151515]">
                        {r.profiles?.full_name || "عضو الفريق"}
                      </span>
                      <span className="text-xs text-[#575B58]">
                        • {formatCairoDate(r.report_date)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#575B58] truncate max-w-2xl">
                      {r.accomplished || "مسودة بدون نص"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    {r.submitted_at && (
                      <span className="text-[11px] text-[#575B58]">
                        أُرسل {formatCairoDateTime(r.submitted_at)}
                      </span>
                    )}
                    <Badge
                      tone={
                        r.status === "approved"
                          ? "green"
                          : r.status === "revision_required"
                            ? "danger"
                            : "gold"
                      }
                    >
                      {REPORT_STATUS_LABELS[r.status]}
                    </Badge>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
