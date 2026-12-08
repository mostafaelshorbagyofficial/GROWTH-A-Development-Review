import { ExternalLink } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AttendanceActionCard } from "@/components/attendance/attendance-action-card";
import {
  AttendanceAdminTools,
  type DaySummaryRow,
  type ExceptionRow,
} from "@/components/attendance/attendance-admin-tools";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
} from "@/components/ui/card";
import { LOCATION_STATUS_LABELS } from "@/lib/constants";
import {
  formatCairoDate,
  formatCairoTime,
  getCairoDateString,
} from "@/lib/utils";
import type { AttendanceRecord, Profile } from "@/lib/types";

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; month?: string }>;
}) {
  const ctx = await requireSession();
  const params = await searchParams;
  const supabase = await createSupabaseServerClient();

  const todayStr = getCairoDateString();
  const selectedDate =
    params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)
      ? params.date
      : todayStr;
  const selectedMonth =
    params.month && /^\d{4}-\d{2}$/.test(params.month)
      ? params.month
      : todayStr.slice(0, 7);

  const monthStart = `${selectedMonth}-01`;
  const [y, m] = selectedMonth.split("-").map(Number);
  const nextMonthDate = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);

  const canViewAll =
    ctx.roles.includes("super_admin") || ctx.permissions.has("attendance.view");
  const canCorrect =
    ctx.roles.includes("super_admin") ||
    ctx.permissions.has("attendance.correct");

  const [todayMetaRes, todayRecRes, historyRes, exceptionsRes, summaryRes, employeesRes] =
    await Promise.all([
      supabase.rpc("my_today"),
      supabase
        .from("attendance")
        .select("*")
        .eq("user_id", ctx.userId)
        .eq("work_date", todayStr)
        .maybeSingle(),
      supabase
        .from("attendance")
        .select("*")
        .eq("user_id", ctx.userId)
        .gte("work_date", monthStart)
        .lt("work_date", nextMonthDate)
        .order("work_date", { ascending: false }),
      supabase
        .from("attendance_exceptions")
        .select("*, profiles:user_id(full_name, email)")
        .order("created_at", { ascending: false })
        .limit(25),
      canViewAll
        ? supabase.rpc("attendance_day_summary", { p_date: selectedDate })
        : Promise.resolve({ data: [] }),
      canCorrect
        ? supabase
            .from("profiles")
            .select("id, full_name, email")
            .eq("is_active", true)
            .order("full_name")
        : Promise.resolve({ data: [] }),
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

  const myHistory = (historyRes.data ?? []) as AttendanceRecord[];
  const presentDays = myHistory.filter((r) => r.check_in_at).length;
  const lateDays = myHistory.filter((r) => r.is_late).length;

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-xl font-bold text-[#151515]">الحضور والانصراف</h1>
        <p className="mt-1 text-xs text-[#575B58]">
          تسجيل الحضور والانصراف الفعلي المرتبط بإحداثيات المتصفح وجداول العمل المرنة بتوقيت القاهرة.
        </p>
      </div>

      <AttendanceActionCard
        todayRecord={(todayRecRes.data as AttendanceRecord | null) ?? null}
        dayStatus={todayMeta.day_status}
        scheduleInfo={todayMeta.schedule}
      />

      <AttendanceAdminTools
        employees={(employeesRes.data ?? []) as Pick<Profile, "id" | "full_name" | "email">[]}
        summaryRows={(summaryRes.data ?? []) as DaySummaryRow[]}
        selectedDate={selectedDate}
        canCorrect={canCorrect}
        exceptions={(exceptionsRes.data ?? []) as ExceptionRow[]}
        currentUserId={ctx.userId}
      />

      {/* Personal Monthly Attendance History */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>سجل حضوري الشهري ({selectedMonth})</CardTitle>
            <p className="mt-0.5 text-xs text-[#575B58]">
              أيام الحضور: <strong>{presentDays}</strong> • أيام التأخير:{" "}
              <strong>{lateDays}</strong>
            </p>
          </div>
          <form method="get" className="flex items-center gap-2">
            <input
              type="month"
              name="month"
              defaultValue={selectedMonth}
              className="rounded-lg border border-[#E2DDD0] bg-white px-2.5 py-1 text-xs"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#0F3E2E] px-3 py-1.5 text-xs font-semibold text-[#F8F6F0] cursor-pointer"
            >
              عرض
            </button>
          </form>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {myHistory.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="لا توجد سجلات حضور في هذا الشهر"
                description="عند تسجيل حضورك اليومي سيظهر السجل الكامل مع التوقيت وحالة الموقع هنا."
              />
            </div>
          ) : (
            <table className="w-full text-right text-xs">
              <thead className="bg-[#FAF8F3] text-[#575B58] border-b border-[#EFECE2]">
                <tr>
                  <th className="px-4 py-3 font-semibold">التاريخ</th>
                  <th className="px-4 py-3 font-semibold">الحضور</th>
                  <th className="px-4 py-3 font-semibold">الانصراف</th>
                  <th className="px-4 py-3 font-semibold">موقع الحضور</th>
                  <th className="px-4 py-3 font-semibold">موقع الانصراف</th>
                  <th className="px-4 py-3 font-semibold">ملاحظات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE2]">
                {myHistory.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#FAF8F3]/60">
                    <td className="px-4 py-3 font-bold text-[#151515]">
                      {formatCairoDate(rec.work_date)}
                    </td>
                    <td className="px-4 py-3">
                      <span>{formatCairoTime(rec.check_in_at)}</span>
                      {rec.is_late && (
                        <Badge tone="danger" className="mr-2">
                          تأخير {rec.late_minutes} د
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">{formatCairoTime(rec.check_out_at)}</td>
                    <td className="px-4 py-3">
                      {rec.check_in_lat != null && rec.check_in_lng != null ? (
                        <a
                          href={`https://www.openstreetmap.org/?mlat=${rec.check_in_lat}&mlon=${rec.check_in_lng}#map=16/${rec.check_in_lat}/${rec.check_in_lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#0F3E2E] font-semibold hover:underline"
                        >
                          <span dir="ltr">
                            {rec.check_in_lat.toFixed(4)}, {rec.check_in_lng.toFixed(4)}
                          </span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : rec.check_in_location_status ? (
                        LOCATION_STATUS_LABELS[rec.check_in_location_status]
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {rec.check_out_lat != null && rec.check_out_lng != null ? (
                        <span dir="ltr" className="text-[#0F3E2E] font-medium">
                          {rec.check_out_lat.toFixed(4)}, {rec.check_out_lng.toFixed(4)}
                        </span>
                      ) : rec.check_out_location_status ? (
                        LOCATION_STATUS_LABELS[rec.check_out_location_status]
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#575B58]">
                      {rec.is_corrected && (
                        <Badge tone="gold" className="ml-1.5">
                          مُصحح إدارياً
                        </Badge>
                      )}
                      {rec.notes || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
