"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Loader2, Shield, Calendar, Bell, History } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  addEmployeeLeaveAction,
  addHolidayAction,
  assignEmployeeScheduleAction,
  deleteEmployeeLeaveAction,
  deleteHolidayAction,
  upsertWorkScheduleAction,
} from "@/lib/actions/attendance";
import {
  toggleRolePermissionAction,
  updateNotificationSettingsAction,
} from "@/lib/actions/users";
import {
  ACTION_LABELS,
  LEAVE_TYPE_LABELS,
  WEEKDAYS_AR,
} from "@/lib/constants";
import { formatCairoDate, formatCairoDateTime, getCairoDateString } from "@/lib/utils";
import type {
  ActivityLog,
  LeaveType,
  Permission,
  Profile,
  Role,
  WorkSchedule,
} from "@/lib/types";

const NOTIFICATION_KEY_LABELS: Record<string, string> = {
  task_assigned: "إسناد مهمة جديدة",
  task_deadline_changed: "تغيير موعد تسليم مهمة",
  task_overdue: "تأخر مهمة عن موعد التسليم",
  task_status: "تغيير حالة المهمة",
  task_comment: "تعليقات المهام",
  submission_received: "استلام تسليم مهمة للمراجعة",
  submission_reviewed: "نتيجة مراجعة التسليم",
  report_reviewed: "نتيجة مراجعة التقرير اليومي",
  report_reminder: "تذكير التقرير اليومي",
  attendance_update: "تحديثات وتصحيحات الحضور",
  project_update: "تحديثات المشاريع",
};

export function SettingsConsole({
  isSuperAdmin,
  canManageSchedules,
  canManageSettings,
  canViewAudit,
  roles,
  permissions,
  rolePermissions,
  schedules,
  employeeSchedules,
  holidays,
  leaves,
  employees,
  notificationSettings,
  auditLogs,
}: {
  isSuperAdmin: boolean;
  canManageSchedules: boolean;
  canManageSettings: boolean;
  canViewAudit: boolean;
  roles: Role[];
  permissions: Permission[];
  rolePermissions: { role_id: string; permission_id: string }[];
  schedules: WorkSchedule[];
  employeeSchedules: {
    id: string;
    user_id: string;
    schedule_id: string;
    effective_from: string;
    effective_to: string | null;
    profiles?: { full_name?: string } | null;
    work_schedules?: { name?: string } | null;
  }[];
  holidays: { id: string; name: string; holiday_date: string }[];
  leaves: {
    id: string;
    user_id: string;
    start_date: string;
    end_date: string;
    leave_type: LeaveType;
    notes: string | null;
    profiles?: { full_name?: string } | null;
  }[];
  employees: Pick<Profile, "id" | "full_name">[];
  notificationSettings: Record<string, boolean>;
  auditLogs: (ActivityLog & { profiles?: { full_name?: string } | null })[];
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState<
    "schedules" | "permissions" | "notifications" | "audit"
  >(
    canManageSchedules
      ? "schedules"
      : isSuperAdmin
        ? "permissions"
        : canViewAudit
          ? "audit"
          : "schedules",
  );

  const [schedModal, setSchedModal] = React.useState<Partial<WorkSchedule> | null>(
    null,
  );
  const [busy, setBusy] = React.useState(false);

  // Quick forms
  const [empSchedUser, setEmpSchedUser] = React.useState(employees[0]?.id ?? "");
  const [empSchedId, setEmpSchedId] = React.useState(schedules[0]?.id ?? "");
  const [empSchedFrom, setEmpSchedFrom] = React.useState(getCairoDateString());

  const [holName, setHolName] = React.useState("");
  const [holDate, setHolDate] = React.useState("");

  const [leaveUser, setLeaveUser] = React.useState(employees[0]?.id ?? "");
  const [leaveFrom, setLeaveFrom] = React.useState(getCairoDateString());
  const [leaveTo, setLeaveTo] = React.useState(getCairoDateString());
  const [leaveType, setLeaveType] = React.useState<LeaveType>("annual");

  const [notifState, setNotifState] =
    React.useState<Record<string, boolean>>(notificationSettings);

  const rpSet = React.useMemo(() => {
    const s = new Set<string>();
    for (const rp of rolePermissions) {
      s.add(`${rp.role_id}:${rp.permission_id}`);
    }
    return s;
  }, [rolePermissions]);

  async function handleSaveSchedule(e: React.FormEvent) {
    e.preventDefault();
    if (!schedModal) return;
    setBusy(true);
    try {
      const res = await upsertWorkScheduleAction({
        id: schedModal.id,
        name: schedModal.name ?? "",
        working_days: schedModal.working_days ?? [0, 1, 2, 3, 4],
        start_time: schedModal.start_time ?? "10:00",
        end_time: schedModal.end_time ?? "18:00",
        grace_minutes: Number(schedModal.grace_minutes ?? 15),
        requires_attendance: schedModal.requires_attendance ?? true,
        requires_daily_report: schedModal.requires_daily_report ?? true,
        report_deadline: schedModal.report_deadline ?? "23:59",
        is_default: schedModal.is_default ?? false,
      });
      if (!res.ok) {
        toast.error(res.error ?? "تعذر حفظ الجدول");
        return;
      }
      toast.success("تم حفظ جدول العمل");
      setSchedModal(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#151515]">الإعدادات والحوكمة</h1>
        <p className="mt-1 text-xs text-[#575B58]">
          جداول العمل المرنة، العطلات والإجازات، مصفوفة الصلاحيات الدقيقة، الإشعارات، وسجل التدقيق الأمني.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E2DDD0] pb-3">
        <TabBtn
          active={tab === "schedules"}
          onClick={() => setTab("schedules")}
          icon={<Calendar className="h-4 w-4" />}
          label="جداول العمل والعطلات"
        />
        {isSuperAdmin && (
          <TabBtn
            active={tab === "permissions"}
            onClick={() => setTab("permissions")}
            icon={<Shield className="h-4 w-4" />}
            label="الأدوار والصلاحيات"
          />
        )}
        {canManageSettings && (
          <TabBtn
            active={tab === "notifications"}
            onClick={() => setTab("notifications")}
            icon={<Bell className="h-4 w-4" />}
            label="إعدادات الإشعارات"
          />
        )}
        {canViewAudit && (
          <TabBtn
            active={tab === "audit"}
            onClick={() => setTab("audit")}
            icon={<History className="h-4 w-4" />}
            label="سجل النشاط والتدقيق"
          />
        )}
      </div>

      {/* 1. Flexible Schedules Tab */}
      {tab === "schedules" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>جداول العمل المعتمدة (توقيت القاهرة)</CardTitle>
              {canManageSchedules && (
                <Button
                  size="sm"
                  onClick={() =>
                    setSchedModal({
                      name: "",
                      working_days: [0, 1, 2, 3, 4],
                      start_time: "10:00",
                      end_time: "18:00",
                      grace_minutes: 15,
                      requires_attendance: true,
                      requires_daily_report: true,
                      report_deadline: "23:59",
                      is_default: false,
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>جدول عمل جديد</span>
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              {schedules.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#EFECE2] bg-[#FAF8F3] p-4 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#151515]">
                        {s.name}
                      </span>
                      {s.is_default && <Badge tone="gold">الافتراضي للشركة</Badge>}
                    </div>
                    <p className="text-[#575B58]">
                      أيام العمل:{" "}
                      {WEEKDAYS_AR.filter((d) => s.working_days.includes(d.dow))
                        .map((d) => d.label)
                        .join("، ") || "لا يوجد"}
                    </p>
                    <p className="text-[#575B58]">
                      الدوام: <strong dir="ltr">{s.start_time.slice(0, 5)}</strong>{" "}
                      إلى <strong dir="ltr">{s.end_time.slice(0, 5)}</strong> •
                      سماح التأخير: {s.grace_minutes} د • موعد التقرير اليومي:{" "}
                      <strong dir="ltr">{s.report_deadline.slice(0, 5)}</strong>
                    </p>
                  </div>

                  {canManageSchedules && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSchedModal(s)}
                    >
                      تعديل الجدول
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          {canManageSchedules && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Assign custom employee schedule */}
              <Card>
                <CardHeader>
                  <CardTitle>تخصيص جدول لموظف محدد</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const res = await assignEmployeeScheduleAction({
                        user_id: empSchedUser,
                        schedule_id: empSchedId,
                        effective_from: empSchedFrom,
                      });
                      if (!res.ok) toast.error(res.error ?? "خطأ");
                      else {
                        toast.success("تم ربط الموظف بجدول العمل");
                        router.refresh();
                      }
                    }}
                    className="space-y-3"
                  >
                    <div>
                      <Label>الموظف</Label>
                      <Select
                        value={empSchedUser}
                        onChange={(e) => setEmpSchedUser(e.target.value)}
                      >
                        {employees.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.full_name}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <Label>الجدول</Label>
                      <Select
                        value={empSchedId}
                        onChange={(e) => setEmpSchedId(e.target.value)}
                      >
                        {schedules.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <Label>يسري اعتباراً من</Label>
                      <Input
                        type="date"
                        value={empSchedFrom}
                        onChange={(e) => setEmpSchedFrom(e.target.value)}
                      />
                    </div>
                    <Button type="submit" size="sm">
                      تطبيق الجدول على الموظف
                    </Button>
                  </form>

                  {employeeSchedules.length > 0 && (
                    <div className="border-t border-[#EFECE2] pt-3 space-y-1.5">
                      {employeeSchedules.map((es) => (
                        <div
                          key={es.id}
                          className="flex items-center justify-between rounded-lg bg-[#FAF8F3] px-3 py-1.5"
                        >
                          <span className="font-semibold">
                            {es.profiles?.full_name} ← {es.work_schedules?.name}
                          </span>
                          <span className="text-[#575B58]">
                            من {formatCairoDate(es.effective_from)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Official Holidays */}
              <Card>
                <CardHeader>
                  <CardTitle>العطلات الرسمية</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const res = await addHolidayAction({
                        name: holName,
                        holiday_date: holDate,
                      });
                      if (!res.ok) toast.error(res.error ?? "خطأ");
                      else {
                        toast.success("تمت إضافة العطلة");
                        setHolName("");
                        setHolDate("");
                        router.refresh();
                      }
                    }}
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                  >
                    <Input
                      required
                      placeholder="اسم المناسبة"
                      value={holName}
                      onChange={(e) => setHolName(e.target.value)}
                    />
                    <Input
                      type="date"
                      required
                      value={holDate}
                      onChange={(e) => setHolDate(e.target.value)}
                    />
                    <Button type="submit" size="sm">
                      إضافة عطلة
                    </Button>
                  </form>

                  <div className="space-y-1.5">
                    {holidays.map((h) => (
                      <div
                        key={h.id}
                        className="flex items-center justify-between rounded-lg bg-[#FAF8F3] px-3 py-2"
                      >
                        <span>
                          <strong>{h.name}</strong> —{" "}
                          {formatCairoDate(h.holiday_date)}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteHolidayAction(h.id);
                            router.refresh();
                          }}
                          className="text-[#9E2A2B] hover:underline cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Employee Leaves */}
          {canManageSchedules && (
            <Card>
              <CardHeader>
                <CardTitle>إجازات الموظفين</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await addEmployeeLeaveAction({
                      user_id: leaveUser,
                      start_date: leaveFrom,
                      end_date: leaveTo,
                      leave_type: leaveType,
                    });
                    if (!res.ok) toast.error(res.error ?? "خطأ");
                    else {
                      toast.success("تم تسجيل الإجازة");
                      router.refresh();
                    }
                  }}
                  className="grid grid-cols-1 sm:grid-cols-5 gap-2"
                >
                  <Select
                    value={leaveUser}
                    onChange={(e) => setLeaveUser(e.target.value)}
                  >
                    {employees.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name}
                      </option>
                    ))}
                  </Select>
                  <Select
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                  >
                    <option value="annual">سنوية</option>
                    <option value="sick">مرضية</option>
                    <option value="unpaid">بدون راتب</option>
                    <option value="other">أخرى</option>
                  </Select>
                  <Input
                    type="date"
                    required
                    value={leaveFrom}
                    onChange={(e) => setLeaveFrom(e.target.value)}
                  />
                  <Input
                    type="date"
                    required
                    value={leaveTo}
                    onChange={(e) => setLeaveTo(e.target.value)}
                  />
                  <Button type="submit" size="sm">
                    تسجيل إجازة
                  </Button>
                </form>

                {leaves.length > 0 && (
                  <div className="space-y-1.5">
                    {leaves.map((lv) => (
                      <div
                        key={lv.id}
                        className="flex items-center justify-between rounded-lg bg-[#FAF8F3] px-3 py-2"
                      >
                        <span>
                          <strong>{lv.profiles?.full_name}</strong> •{" "}
                          {LEAVE_TYPE_LABELS[lv.leave_type]} من{" "}
                          {formatCairoDate(lv.start_date)} إلى{" "}
                          {formatCairoDate(lv.end_date)}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteEmployeeLeaveAction(lv.id);
                            router.refresh();
                          }}
                          className="text-[#9E2A2B] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* 2. Granular Permissions Matrix (Super Admin only) */}
      {tab === "permissions" && isSuperAdmin && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>مصفوفة الصلاحيات الدقيقة للأدوار</CardTitle>
              <p className="mt-0.5 text-xs text-[#575B58]">
                يمتلك المدير العام جميع الصلاحيات دائماً، ويمكنه تخصيص صلاحيات الإدارة وباقي الأدوار لحظياً على مستوى قاعدة البيانات (RLS).
              </p>
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#FAF8F3] border-b border-[#EFECE2]">
                <tr>
                  <th className="px-4 py-3 font-bold">الصلاحية</th>
                  {roles
                    .filter((r) => r.key !== "super_admin")
                    .map((r) => (
                      <th key={r.id} className="px-3 py-3 font-bold text-center">
                        {r.name_ar}
                      </th>
                    ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE2]">
                {permissions.map((perm) => (
                  <tr key={perm.id} className="hover:bg-[#FAF8F3]/60">
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-[#151515]">
                        {perm.name_ar}
                      </p>
                      <p className="text-[10px] text-[#575B58] font-mono">
                        {perm.key}
                      </p>
                    </td>
                    {roles
                      .filter((r) => r.key !== "super_admin")
                      .map((r) => {
                        const active = rpSet.has(`${r.id}:${perm.id}`);
                        return (
                          <td key={r.id} className="px-3 py-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={active}
                              onChange={async (e) => {
                                const res = await toggleRolePermissionAction(
                                  r.id,
                                  perm.id,
                                  e.target.checked,
                                );
                                if (!res.ok) toast.error(res.error ?? "خطأ");
                                else router.refresh();
                              }}
                              className="h-4 w-4 accent-[#0F3E2E] cursor-pointer"
                            />
                          </td>
                        );
                      })}
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* 3. Notification Settings */}
      {tab === "notifications" && canManageSettings && (
        <Card>
          <CardHeader>
            <CardTitle>تفعيل وإيقاف أنواع الإشعارات الداخلية</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {Object.entries(NOTIFICATION_KEY_LABELS).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between rounded-xl border border-[#EFECE2] bg-[#FAF8F3] px-4 py-3 cursor-pointer"
              >
                <span className="font-semibold text-[#151515]">{label}</span>
                <input
                  type="checkbox"
                  checked={notifState[key] ?? true}
                  onChange={(e) =>
                    setNotifState({ ...notifState, [key]: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#0F3E2E]"
                />
              </label>
            ))}
            <div className="flex justify-end pt-2">
              <Button
                onClick={async () => {
                  const res = await updateNotificationSettingsAction(notifState);
                  if (!res.ok) toast.error(res.error ?? "خطأ");
                  else toast.success("تم حفظ إعدادات الإشعارات");
                }}
              >
                حفظ إعدادات الإشعارات
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 4. Audit Log Viewer */}
      {tab === "audit" && canViewAudit && (
        <Card>
          <CardHeader>
            <CardTitle>سجل التدقيق الأمني للعمليات الحساسة</CardTitle>
            <Badge tone="green">محمي ضد الحذف والتعديل</Badge>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#FAF8F3] border-b border-[#EFECE2] text-[#575B58]">
                <tr>
                  <th className="px-4 py-3 font-semibold">التوقيت</th>
                  <th className="px-4 py-3 font-semibold">المنفذ</th>
                  <th className="px-4 py-3 font-semibold">الإجراء</th>
                  <th className="px-4 py-3 font-semibold">الكيان</th>
                  <th className="px-4 py-3 font-semibold">البيانات التفصيلية</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE2]">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAF8F3]/60">
                    <td className="px-4 py-2.5 whitespace-nowrap text-[#575B58]">
                      {formatCairoDateTime(log.created_at)}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-[#151515]">
                      {log.profiles?.full_name || "النظام"}
                    </td>
                    <td className="px-4 py-2.5 font-bold text-[#0F3E2E]">
                      {ACTION_LABELS[log.action] ?? log.action}
                    </td>
                    <td className="px-4 py-2.5 text-[#575B58]">
                      {log.entity_type}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-[#575B58] max-w-md truncate">
                      <span dir="ltr">{JSON.stringify(log.metadata)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Work Schedule Editor Modal */}
      <Modal
        open={schedModal !== null}
        onClose={() => setSchedModal(null)}
        title={schedModal?.id ? "تعديل جدول العمل" : "إضافة جدول عمل جديد"}
      >
        {schedModal && (
          <form onSubmit={handleSaveSchedule} className="space-y-4 text-xs">
            <div>
              <Label>اسم الجدول *</Label>
              <Input
                required
                value={schedModal.name ?? ""}
                onChange={(e) =>
                  setSchedModal({ ...schedModal, name: e.target.value })
                }
              />
            </div>

            <div>
              <Label>أيام العمل الأسبوعية</Label>
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS_AR.map((d) => {
                  const selected = (schedModal.working_days ?? []).includes(
                    d.dow,
                  );
                  return (
                    <button
                      key={d.dow}
                      type="button"
                      onClick={() => {
                        const curr = schedModal.working_days ?? [];
                        setSchedModal({
                          ...schedModal,
                          working_days: selected
                            ? curr.filter((x) => x !== d.dow)
                            : [...curr, d.dow].sort(),
                        });
                      }}
                      className={`rounded-lg border px-3 py-1.5 font-semibold cursor-pointer ${
                        selected
                          ? "border-[#0F3E2E] bg-[#0F3E2E] text-[#F8F6F0]"
                          : "border-[#E2DDD0] bg-white text-[#575B58]"
                      }`}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <Label>وقت البدء</Label>
                <Input
                  type="time"
                  value={(schedModal.start_time ?? "10:00").slice(0, 5)}
                  onChange={(e) =>
                    setSchedModal({ ...schedModal, start_time: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>وقت الانتهاء</Label>
                <Input
                  type="time"
                  value={(schedModal.end_time ?? "18:00").slice(0, 5)}
                  onChange={(e) =>
                    setSchedModal({ ...schedModal, end_time: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>سماح التأخير (د)</Label>
                <Input
                  type="number"
                  min={0}
                  max={240}
                  value={schedModal.grace_minutes ?? 15}
                  onChange={(e) =>
                    setSchedModal({
                      ...schedModal,
                      grace_minutes: Number(e.target.value),
                    })
                  }
                />
              </div>
              <div>
                <Label>موعد التقرير</Label>
                <Input
                  type="time"
                  value={(schedModal.report_deadline ?? "23:59").slice(0, 5)}
                  onChange={(e) =>
                    setSchedModal({
                      ...schedModal,
                      report_deadline: e.target.value,
                    })
                  }
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={schedModal.requires_attendance ?? true}
                  onChange={(e) =>
                    setSchedModal({
                      ...schedModal,
                      requires_attendance: e.target.checked,
                    })
                  }
                  className="accent-[#0F3E2E]"
                />
                <span>يتطلب تسجيل حضور يومي</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={schedModal.requires_daily_report ?? true}
                  onChange={(e) =>
                    setSchedModal({
                      ...schedModal,
                      requires_daily_report: e.target.checked,
                    })
                  }
                  className="accent-[#0F3E2E]"
                />
                <span>يتطلب إرسال تقرير نشاط يومي</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={schedModal.is_default ?? false}
                  onChange={(e) =>
                    setSchedModal({
                      ...schedModal,
                      is_default: e.target.checked,
                    })
                  }
                  className="accent-[#0F3E2E]"
                />
                <span>تعيين كجدول افتراضي للشركة</span>
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setSchedModal(null)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={busy}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>حفظ</span>
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

function TabBtn({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
        active
          ? "bg-[#0F3E2E] text-[#F8F6F0]"
          : "bg-white border border-[#E2DDD0] text-[#575B58] hover:text-[#151515]"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
