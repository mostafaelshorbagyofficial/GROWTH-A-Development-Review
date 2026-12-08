"use client";

import * as React from "react";
import {
  MapPin,
  LogIn,
  LogOut,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea, Label } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { checkInAction, checkOutAction } from "@/lib/actions/attendance";
import { formatCairoTime } from "@/lib/utils";
import { LOCATION_STATUS_LABELS } from "@/lib/constants";
import type { AttendanceRecord, LocationStatus } from "@/lib/types";

interface GeoCapture {
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  status: LocationStatus;
}

function requestSingleGeolocation(): Promise<GeoCapture> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      resolve({ lat: null, lng: null, accuracy: null, status: "unavailable" });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          status: "verified",
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          resolve({ lat: null, lng: null, accuracy: null, status: "denied" });
        } else {
          resolve({ lat: null, lng: null, accuracy: null, status: "unavailable" });
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      },
    );
  });
}

export function AttendanceActionCard({
  todayRecord,
  dayStatus,
  scheduleInfo,
  compact = false,
}: {
  todayRecord: AttendanceRecord | null;
  dayStatus: string;
  scheduleInfo: {
    name: string;
    start_time: string;
    end_time: string;
    grace_minutes: number;
  } | null;
  compact?: boolean;
}) {
  const [loading, setLoading] = React.useState<"in" | "out" | null>(null);
  const [pendingAction, setPendingAction] = React.useState<{
    kind: "in" | "out";
    status: "denied" | "unavailable";
  } | null>(null);
  const [exceptionReason, setExceptionReason] = React.useState("");

  const hasCheckedIn = Boolean(todayRecord?.check_in_at);
  const hasCheckedOut = Boolean(todayRecord?.check_out_at);

  async function triggerAttendance(kind: "in" | "out") {
    setLoading(kind);
    try {
      const geo = await requestSingleGeolocation();
      if (geo.status !== "verified") {
        setPendingAction({ kind, status: geo.status });
        setLoading(null);
        return;
      }

      const fn = kind === "in" ? checkInAction : checkOutAction;
      const res = await fn({
        lat: geo.lat,
        lng: geo.lng,
        accuracy: geo.accuracy,
        location_status: "verified",
      });

      if (!res.ok) {
        toast.error(res.error ?? "تعذر تسجيل العملية");
        return;
      }
      toast.success(
        kind === "in"
          ? "تم تسجيل الحضور بنجاح مع إحداثيات الموقع"
          : "تم تسجيل الانصراف بنجاح",
      );
    } finally {
      setLoading(null);
    }
  }

  async function confirmExceptionSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingAction) return;
    if (exceptionReason.trim().length < 5) {
      toast.error("يرجى توضيح سبب تعذر مشاركة الموقع");
      return;
    }

    setLoading(pendingAction.kind);
    try {
      const fn = pendingAction.kind === "in" ? checkInAction : checkOutAction;
      const res = await fn({
        lat: null,
        lng: null,
        accuracy: null,
        location_status: pendingAction.status,
        reason: exceptionReason.trim(),
      });
      if (!res.ok) {
        toast.error(res.error ?? "تعذر إرسال الطلب");
        return;
      }
      toast.success(
        "تم تسجيل الوقت مع فتح طلب استثناء موقع بانتظار مراجعة الإدارة",
      );
      setPendingAction(null);
      setExceptionReason("");
    } finally {
      setLoading(null);
    }
  }

  const dayStatusLabel: Record<string, string> = {
    working: "يوم عمل مجدول",
    off: "عطلة أسبوعية حسب الجدول",
    holiday: "عطلة رسمية",
    leave: "في إجازة مسجلة",
  };

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#0F3E2E]" />
            <CardTitle>حضور وانصراف اليوم</CardTitle>
          </div>
          <Badge tone={dayStatus === "working" ? "green" : "gold"}>
            {dayStatusLabel[dayStatus] ?? dayStatus}
          </Badge>
        </CardHeader>

        <CardContent className="space-y-4">
          {scheduleInfo && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#FAF8F3] border border-[#EFECE2] px-3.5 py-2 text-xs text-[#575B58]">
              <span>
                الجدول: <strong className="text-[#151515]">{scheduleInfo.name}</strong>
              </span>
              <span dir="ltr" className="font-semibold text-[#0F3E2E]">
                {scheduleInfo.start_time.slice(0, 5)} → {scheduleInfo.end_time.slice(0, 5)}
              </span>
              <span>فترة السماح: {scheduleInfo.grace_minutes} دقيقة</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-[#E2DDD0] bg-[#FAF8F3] p-3.5">
              <p className="text-xs text-[#575B58]">وقت الحضور</p>
              <p className="mt-1 text-base font-bold text-[#151515]">
                {formatCairoTime(todayRecord?.check_in_at)}
              </p>
              {todayRecord?.check_in_location_status && (
                <p className="mt-1 text-[11px] text-[#575B58]">
                  {LOCATION_STATUS_LABELS[todayRecord.check_in_location_status]}
                  {todayRecord.is_late && (
                    <span className="mr-1.5 text-[#9E2A2B] font-semibold">
                      (تأخير {todayRecord.late_minutes} د)
                    </span>
                  )}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-[#E2DDD0] bg-[#FAF8F3] p-3.5">
              <p className="text-xs text-[#575B58]">وقت الانصراف</p>
              <p className="mt-1 text-base font-bold text-[#151515]">
                {formatCairoTime(todayRecord?.check_out_at)}
              </p>
              {todayRecord?.check_out_location_status && (
                <p className="mt-1 text-[11px] text-[#575B58]">
                  {LOCATION_STATUS_LABELS[todayRecord.check_out_location_status]}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="primary"
              disabled={hasCheckedIn || loading !== null}
              onClick={() => triggerAttendance("in")}
              className="flex-1 min-w-[140px]"
            >
              {loading === "in" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              <span>{hasCheckedIn ? "تم تسجيل الحضور" : "تسجيل الحضور"}</span>
            </Button>

            <Button
              type="button"
              variant="gold"
              disabled={!hasCheckedIn || hasCheckedOut || loading !== null}
              onClick={() => triggerAttendance("out")}
              className="flex-1 min-w-[140px]"
            >
              {loading === "out" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : hasCheckedOut ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
              <span>{hasCheckedOut ? "تم تسجيل الانصراف" : "تسجيل الانصراف"}</span>
            </Button>
          </div>

          {!compact && (
            <div className="flex items-start gap-2 rounded-lg bg-[#F1EEE5]/80 p-3 text-[11px] text-[#575B58] leading-relaxed">
              <Info className="h-4 w-4 shrink-0 text-[#0F3E2E] mt-0.5" />
              <span>
                يُلتقط الموقع الجغرافي لحظة الضغط على زر الحضور أو الانصراف فقط دون أي تتبع مستمر.
                ملاحظة أمنية: إحداثيات المتصفح تُسجّل كمؤشر تشغيلي ولا تُعد وحدها إثباتاً قاطعاً ضد برامج تزييف GPS.
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        title="تعذر التحقق من الموقع الجغرافي"
        description="لم نتمكن من قراءة إحداثيات المتصفح. لن يتم تسجيل موقع مُتحقق منه."
      >
        <form onSubmit={confirmExceptionSubmit} className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-[#D4AF57] bg-[#F7EFD9] p-3.5 text-xs text-[#151515]">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#7A5E18] mt-0.5" />
            <div>
              <p className="font-bold">
                {pendingAction?.status === "denied"
                  ? "تم رفض إذن الوصول للموقع في المتصفح."
                  : "خدمة تحديد الموقع غير متاحة حالياً على جهازك."}
              </p>
              <p className="mt-1 text-[#575B58]">
                يمكنك تفعيل إذن الموقع من شريط عنوان المتصفح والمحاولة مجدداً، أو إرسال طلب استثناء للإدارة مع توضيح السبب دون تزوير حالة الموقع.
              </p>
            </div>
          </div>

          <div>
            <Label htmlFor="exc-reason">سبب طلب الاستثناء</Label>
            <Textarea
              id="exc-reason"
              required
              placeholder="مثال: أعمل من جهاز مكتبي بدون GPS أو تعطل إذن المتصفح..."
              value={exceptionReason}
              onChange={(e) => setExceptionReason(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPendingAction(null)}
            >
              إلغاء والمحاولة مجدداً
            </Button>
            <Button type="submit" disabled={loading !== null}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>تسجيل مع طلب استثناء</span>
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
