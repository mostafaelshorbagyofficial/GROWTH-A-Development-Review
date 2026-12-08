"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Edit3, FileWarning, Check, X, Loader2, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  correctAttendanceAction,
  reviewAttendanceExceptionAction,
  submitAttendanceExceptionAction,
} from "@/lib/actions/attendance";
import {
  EXCEPTION_TYPE_LABELS,
  LOCATION_STATUS_LABELS,
  REQUEST_STATUS_LABELS,
} from "@/lib/constants";
import { formatCairoDate, formatCairoTime, getCairoDateString } from "@/lib/utils";
import type { ExceptionType, LocationStatus, Profile, RequestStatus } from "@/lib/types";

export interface DaySummaryRow {
  user_id: string;
  full_name: string;
  job_title: string | null;
  day_status: string;
  state: string;
  attendance_id: string | null;
  check_in_at: string | null;
  check_out_at: string | null;
  is_late: boolean;
  late_minutes: number;
  check_in_location_status: LocationStatus | null;
  check_out_location_status: LocationStatus | null;
  check_in_lat: number | null;
  check_in_lng: number | null;
  is_corrected: boolean;
}

export interface ExceptionRow {
  id: string;
  user_id: string;
  work_date: string;
  exception_type: ExceptionType;
  reason: string;
  status: RequestStatus;
  review_note: string | null;
  created_at: string;
  profiles?: { full_name?: string; email?: string } | null;
}

export function AttendanceAdminTools({
  employees,
  summaryRows,
  selectedDate,
  canCorrect,
  exceptions,
  currentUserId,
}: {
  employees: Pick<Profile, "id" | "full_name" | "email">[];
  summaryRows: DaySummaryRow[];
  selectedDate: string;
  canCorrect: boolean;
  exceptions: ExceptionRow[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [excModal, setExcModal] = React.useState(false);
  const [corrModal, setCorrModal] = React.useState<{
    userId: string;
    date: string;
  } | null>(null);

  const [excDate, setExcDate] = React.useState(getCairoDateString());
  const [excType, setExcType] = React.useState<ExceptionType>("missed_check_in");
  const [excReason, setExcReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const [corrUserId, setCorrUserId] = React.useState("");
  const [corrDate, setCorrDate] = React.useState(selectedDate);
  const [corrIn, setCorrIn] = React.useState("10:00");
  const [corrOut, setCorrOut] = React.useState("18:00");
  const [corrReason, setCorrReason] = React.useState("");

  function openCorrection(userId: string, date: string) {
    setCorrUserId(userId);
    setCorrDate(date);
    setCorrReason("");
    setCorrModal({ userId, date });
  }

  async function submitException(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await submitAttendanceExceptionAction({
        work_date: excDate,
        exception_type: excType,
        reason: excReason,
      });
      if (!res.ok) {
        toast.error(res.error ?? "تعذر إرسال الطلب");
        return;
      }
      toast.success("تم إرسال طلب الاستثناء بنجاح");
      setExcModal(false);
      setExcReason("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function submitCorrection(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await correctAttendanceAction({
        user_id: corrUserId,
        work_date: corrDate,
        check_in_time: corrIn || null,
        check_out_time: corrOut || null,
        reason: corrReason,
      });
      if (!res.ok) {
        toast.error(res.error ?? "تعذر حفظ التصحيح");
        return;
      }
      toast.success("تم تصحيح سجل الحضور وتسجيل العملية في سجل التدقيق");
      setCorrModal(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleReviewException(id: string, decision: "approved" | "rejected") {
    const res = await reviewAttendanceExceptionAction(id, decision);
    if (!res.ok) {
      toast.error(res.error ?? "تعذر تحديث الطلب");
      return;
    }
    toast.success(decision === "approved" ? "تم قبول الطلب" : "تم رفض الطلب");
    router.refresh();
  }

  const stateLabels: Record<string, { label: string; tone: "green" | "gold" | "danger" | "neutral" }> = {
    present: { label: "حاضر", tone: "green" },
    late: { label: "متأخر", tone: "gold" },
    absent: { label: "غائب", tone: "danger" },
    pending: { label: "لم يبدأ بعد", tone: "neutral" },
    off: { label: "عطلة أسبوعية", tone: "neutral" },
    holiday: { label: "عطلة رسمية", tone: "gold" },
    leave: { label: "إجازة", tone: "gold" },
    not_required: { label: "غير مطلوب", tone: "neutral" },
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" size="sm" onClick={() => setExcModal(true)}>
          <FileWarning className="h-4 w-4" />
          <span>تقديم طلب استثناء حضور</span>
        </Button>

        {canCorrect && employees.length > 0 && (
          <Button
            variant="subtle"
            size="sm"
            onClick={() =>
              openCorrection(
                employees.find((e) => e.id !== currentUserId)?.id ?? employees[0].id,
                selectedDate,
              )
            }
          >
            <Edit3 className="h-4 w-4" />
            <span>تصحيح إداري لسجل حضور</span>
          </Button>
        )}
      </div>

      {/* Company Daily Summary Table (Management / Super Admin) */}
      {summaryRows.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>
              كشف حضور الموظفين ليوم {formatCairoDate(selectedDate)}
            </CardTitle>
            <input
              type="date"
              defaultValue={selectedDate}
              onChange={(e) => {
                if (e.target.value) {
                  router.push(`/attendance?date=${e.target.value}`);
                }
              }}
              className="rounded-lg border border-[#E2DDD0] bg-white px-2.5 py-1 text-xs"
            />
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#FAF8F3] text-[#575B58] border-b border-[#EFECE2]">
                <tr>
                  <th className="px-4 py-3 font-semibold">الموظف</th>
                  <th className="px-4 py-3 font-semibold">الحالة</th>
                  <th className="px-4 py-3 font-semibold">الحضور</th>
                  <th className="px-4 py-3 font-semibold">الانصراف</th>
                  <th className="px-4 py-3 font-semibold">الموقع الجغرافي</th>
                  {canCorrect && <th className="px-4 py-3 font-semibold">إجراء</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE2]">
                {summaryRows.map((row) => {
                  const st = stateLabels[row.state] ?? {
                    label: row.state,
                    tone: "neutral" as const,
                  };
                  return (
                    <tr key={row.user_id} className="hover:bg-[#FAF8F3]/60">
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#151515]">{row.full_name}</p>
                        {row.job_title && (
                          <p className="text-[11px] text-[#575B58]">{row.job_title}</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={st.tone}>{st.label}</Badge>
                        {row.is_late && (
                          <span className="mr-1.5 text-[11px] text-[#9E2A2B] font-semibold">
                            +{row.late_minutes} د
                          </span>
                        )}
                        {row.is_corrected && (
                          <span className="mr-1.5 text-[11px] text-[#7A5E18]">
                            (مُصحح)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {formatCairoTime(row.check_in_at)}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {formatCairoTime(row.check_out_at)}
                      </td>
                      <td className="px-4 py-3">
                        {row.check_in_lat != null && row.check_in_lng != null ? (
                          <a
                            href={`https://www.openstreetmap.org/?mlat=${row.check_in_lat}&mlon=${row.check_in_lng}#map=16/${row.check_in_lat}/${row.check_in_lng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#0F3E2E] font-semibold hover:underline"
                          >
                            <span dir="ltr">
                              {row.check_in_lat.toFixed(4)}, {row.check_in_lng.toFixed(4)}
                            </span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : row.check_in_location_status ? (
                          <span className="text-[#575B58]">
                            {LOCATION_STATUS_LABELS[row.check_in_location_status]}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      {canCorrect && (
                        <td className="px-4 py-3">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openCorrection(row.user_id, selectedDate)}
                          >
                            تصحيح
                          </Button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Exceptions List */}
      {exceptions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>طلبات استثناء الحضور</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {exceptions.map((ex) => (
              <div
                key={ex.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#EFECE2] bg-[#FAF8F3] p-3.5 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#151515]">
                      {ex.profiles?.full_name || "موظف"}
                    </span>
                    <span className="text-[#575B58]">
                      • {formatCairoDate(ex.work_date)}
                    </span>
                    <Badge tone="gold">
                      {EXCEPTION_TYPE_LABELS[ex.exception_type]}
                    </Badge>
                    <Badge
                      tone={
                        ex.status === "approved"
                          ? "green"
                          : ex.status === "rejected"
                            ? "danger"
                            : "neutral"
                      }
                    >
                      {REQUEST_STATUS_LABELS[ex.status]}
                    </Badge>
                  </div>
                  <p className="text-[#575B58]">{ex.reason}</p>
                </div>

                {canCorrect &&
                  ex.status === "pending" &&
                  ex.user_id !== currentUserId && (
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => handleReviewException(ex.id, "approved")}
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>قبول</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => handleReviewException(ex.id, "rejected")}
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>رفض</span>
                      </Button>
                    </div>
                  )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Submit Exception Modal */}
      <Modal
        open={excModal}
        onClose={() => setExcModal(false)}
        title="تقديم طلب استثناء حضور"
      >
        <form onSubmit={submitException} className="space-y-4">
          <div>
            <Label>التاريخ</Label>
            <Input
              type="date"
              required
              value={excDate}
              onChange={(e) => setExcDate(e.target.value)}
            />
          </div>
          <div>
            <Label>نوع الاستثناء</Label>
            <Select
              value={excType}
              onChange={(e) => setExcType(e.target.value as ExceptionType)}
            >
              <option value="missed_check_in">نسيان تسجيل الحضور</option>
              <option value="missed_check_out">نسيان تسجيل الانصراف</option>
              <option value="location_denied">تعذر مشاركة الموقع الجغرافي</option>
              <option value="other">سبب آخر</option>
            </Select>
          </div>
          <div>
            <Label>التفاصيل والسبب</Label>
            <Textarea
              required
              value={excReason}
              onChange={(e) => setExcReason(e.target.value)}
              placeholder="اشرح سبب الاستثناء بوضوح..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setExcModal(false)}>
              إلغاء
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>إرسال الطلب</span>
            </Button>
          </div>
        </form>
      </Modal>

      {/* Administrative Correction Modal */}
      <Modal
        open={corrModal !== null}
        onClose={() => setCorrModal(null)}
        title="تصحيح إداري لسجل الحضور"
        description="جميع التصحيحات تُحفظ في سجل التدقيق غير القابل للتعديل مع القيم قبل وبعد التصحيح."
      >
        <form onSubmit={submitCorrection} className="space-y-4">
          <div>
            <Label>الموظف</Label>
            <Select
              value={corrUserId}
              onChange={(e) => setCorrUserId(e.target.value)}
              required
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name || emp.email}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>تاريخ يوم العمل</Label>
            <Input
              type="date"
              required
              value={corrDate}
              onChange={(e) => setCorrDate(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>وقت الحضور (توقيت القاهرة)</Label>
              <Input
                type="time"
                value={corrIn}
                onChange={(e) => setCorrIn(e.target.value)}
              />
            </div>
            <div>
              <Label>وقت الانصراف (توقيت القاهرة)</Label>
              <Input
                type="time"
                value={corrOut}
                onChange={(e) => setCorrOut(e.target.value)}
              />
            </div>
          </div>
          <div>
            <Label>سبب التصحيح (إلزامي للتدقيق)</Label>
            <Textarea
              required
              value={corrReason}
              onChange={(e) => setCorrReason(e.target.value)}
              placeholder="مثال: موافقة على طلب استثناء نسيان تسجيل الانصراف..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCorrModal(null)}>
              إلغاء
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>اعتماد التصحيح</span>
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
