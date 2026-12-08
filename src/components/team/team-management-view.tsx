"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  UserPlus,
  Edit3,
  KeyRound,
  Power,
  Loader2,
  Copy,
  Mail,
  Phone,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  createUserAction,
  sendEmployeePasswordResetAction,
  toggleUserActiveAction,
  updateEmployeeAction,
} from "@/lib/actions/users";
import { ROLE_LABELS } from "@/lib/constants";
import type { Profile, Role } from "@/lib/types";

export interface TeamMemberRow extends Profile {
  role_keys: string[];
}

export function TeamManagementView({
  members,
  roles,
  canCreate,
  canUpdate,
  canDeactivate,
  isSuperAdmin,
  currentUserId,
}: {
  members: TeamMemberRow[];
  roles: Role[];
  canCreate: boolean;
  canUpdate: boolean;
  canDeactivate: boolean;
  isSuperAdmin: boolean;
  currentUserId: string;
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = React.useState(false);
  const [editMember, setEditMember] = React.useState<TeamMemberRow | null>(null);
  const [generatedLink, setGeneratedLink] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const assignableRoles = roles.filter(
    (r) => isSuperAdmin || (r.key !== "super_admin" && r.key !== "management"),
  );

  const [newForm, setNewForm] = React.useState({
    email: "",
    full_name: "",
    job_title: "",
    phone: "",
    role_keys: ["designer"] as string[],
    mode: "invite" as "invite" | "setup_link",
  });

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await createUserAction(newForm);
      if (!res.ok) {
        toast.error(res.error ?? "تعذر إنشاء الحساب");
        return;
      }
      if (res.data?.setupLink) {
        setGeneratedLink(res.data.setupLink);
      } else {
        toast.success("تم إرسال دعوة الانضمام إلى البريد الإلكتروني للموظف");
      }
      setCreateOpen(false);
      setNewForm({
        email: "",
        full_name: "",
        job_title: "",
        phone: "",
        role_keys: ["designer"],
        mode: "invite",
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editMember) return;
    setBusy(true);
    try {
      const res = await updateEmployeeAction({
        user_id: editMember.id,
        full_name: editMember.full_name,
        job_title: editMember.job_title,
        phone: editMember.phone,
        role_keys: editMember.role_keys,
      });
      if (!res.ok) {
        toast.error(res.error ?? "تعذر تحديث بيانات الموظف");
        return;
      }
      toast.success("تم تحديث بيانات وأدوار الموظف");
      setEditMember(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleActive(m: TeamMemberRow) {
    const res = await toggleUserActiveAction(m.id, !m.is_active);
    if (!res.ok) {
      toast.error(res.error ?? "تعذر تغيير حالة الحساب");
      return;
    }
    toast.success(m.is_active ? "تم إيقاف الحساب" : "تم تفعيل الحساب");
    router.refresh();
  }

  async function handleResetPassword(m: TeamMemberRow) {
    const res = await sendEmployeePasswordResetAction(m.id, "email");
    if (!res.ok) {
      toast.error(res.error ?? "تعذر إرسال رابط التعيين");
      return;
    }
    toast.success(`تم إرسال رابط إعادة تعيين كلمة المرور إلى ${m.email}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#151515]">فريق العمل</h1>
          <p className="mt-1 text-xs text-[#575B58]">
            دليل فريق وكالة GROWTH A، إسناد الأدوار الوظيفية، وتفعيل وإدارة الحسابات بأمان.
          </p>
        </div>

        {canCreate && (
          <Button onClick={() => setCreateOpen(true)}>
            <UserPlus className="h-4 w-4" />
            <span>إضافة عضو جديد</span>
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {members.map((m) => {
          const targetIsSuper = m.role_keys.includes("super_admin");
          const canModifyTarget =
            canUpdate && (!targetIsSuper || isSuperAdmin);

          return (
            <Card key={m.id}>
              <CardContent className="p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0F3E2E] text-[#D4AF57] font-bold text-sm">
                      {(m.full_name || m.email || "G").charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold text-[#151515] truncate">
                        {m.full_name || "بدون اسم"}
                      </h2>
                      <p className="text-xs text-[#575B58] truncate">
                        {m.job_title || "عضو الفريق"}
                      </p>
                    </div>
                  </div>
                  <Badge tone={m.is_active ? "green" : "danger"}>
                    {m.is_active ? "نشط" : "موقوف"}
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {m.role_keys.length === 0 ? (
                    <Badge tone="neutral">موظف</Badge>
                  ) : (
                    m.role_keys.map((rk) => (
                      <Badge
                        key={rk}
                        tone={rk === "super_admin" ? "gold" : "green"}
                      >
                        {ROLE_LABELS[rk] ?? rk}
                      </Badge>
                    ))
                  )}
                </div>

                <div className="space-y-1 text-xs text-[#575B58] border-t border-[#EFECE2] pt-3">
                  <p className="flex items-center gap-1.5 truncate">
                    <Mail className="h-3.5 w-3.5 text-[#0F3E2E]" />
                    <span dir="ltr" className="truncate">
                      {m.email}
                    </span>
                  </p>
                  {m.phone && (
                    <p className="flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-[#0F3E2E]" />
                      <span dir="ltr">{m.phone}</span>
                    </p>
                  )}
                </div>

                {canModifyTarget && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEditMember({ ...m })}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>تعديل</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleResetPassword(m)}
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>استعادة كلمة المرور</span>
                    </Button>
                    {canDeactivate && m.id !== currentUserId && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleToggleActive(m)}
                      >
                        <Power className="h-3.5 w-3.5" />
                        <span>{m.is_active ? "إيقاف" : "تفعيل"}</span>
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Create User Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="إضافة عضو جديد لفريق GROWTH A"
        description="لا يتم تخزين أو تعيين كلمات مرور مؤقتة مكشوفة؛ يتلقى الموظف دعوة رسمية لإعداد كلمته بنفسه."
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div>
            <Label>الاسم الكامل *</Label>
            <Input
              required
              value={newForm.full_name}
              onChange={(e) =>
                setNewForm({ ...newForm, full_name: e.target.value })
              }
            />
          </div>
          <div>
            <Label>البريد الإلكتروني الرسمي *</Label>
            <Input
              type="email"
              dir="ltr"
              required
              value={newForm.email}
              onChange={(e) =>
                setNewForm({ ...newForm, email: e.target.value })
              }
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label>المسمى الوظيفي</Label>
              <Input
                value={newForm.job_title}
                onChange={(e) =>
                  setNewForm({ ...newForm, job_title: e.target.value })
                }
                placeholder="مثال: مصمم جرافيك أول"
              />
            </div>
            <div>
              <Label>رقم الهاتف</Label>
              <Input
                dir="ltr"
                value={newForm.phone}
                onChange={(e) =>
                  setNewForm({ ...newForm, phone: e.target.value })
                }
              />
            </div>
          </div>

          <div>
            <Label>طريقة التهيئة الآمنة</Label>
            <Select
              value={newForm.mode}
              onChange={(e) =>
                setNewForm({
                  ...newForm,
                  mode: e.target.value as "invite" | "setup_link",
                })
              }
            >
              <option value="invite">
                إرسال دعوة عبر البريد الإلكتروني (Supabase Invite)
              </option>
              <option value="setup_link">
                إنشاء رابط إعداد كلمة مرور آمن لمرة واحدة
              </option>
            </Select>
          </div>

          <div>
            <Label>الأدوار المسندة *</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl border border-[#E2DDD0] bg-white p-3">
              {assignableRoles.map((r) => (
                <label
                  key={r.id}
                  className="flex items-center gap-2 text-xs cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={newForm.role_keys.includes(r.key)}
                    onChange={() =>
                      setNewForm((prev) => ({
                        ...prev,
                        role_keys: prev.role_keys.includes(r.key)
                          ? prev.role_keys.filter((x) => x !== r.key)
                          : [...prev.role_keys, r.key],
                      }))
                    }
                    className="accent-[#0F3E2E]"
                  />
                  <span>{r.name_ar}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>إنشاء الحساب</span>
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        open={editMember !== null}
        onClose={() => setEditMember(null)}
        title="تعديل ملف الموظف والأدوار"
      >
        {editMember && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div>
              <Label>الاسم الكامل *</Label>
              <Input
                required
                value={editMember.full_name}
                onChange={(e) =>
                  setEditMember({ ...editMember, full_name: e.target.value })
                }
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>المسمى الوظيفي</Label>
                <Input
                  value={editMember.job_title ?? ""}
                  onChange={(e) =>
                    setEditMember({ ...editMember, job_title: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>الهاتف</Label>
                <Input
                  dir="ltr"
                  value={editMember.phone ?? ""}
                  onChange={(e) =>
                    setEditMember({ ...editMember, phone: e.target.value })
                  }
                />
              </div>
            </div>

            {(editMember.id !== currentUserId || isSuperAdmin) && (
              <div>
                <Label>الأدوار الوظيفية</Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl border border-[#E2DDD0] bg-white p-3">
                  {assignableRoles.map((r) => (
                    <label
                      key={r.id}
                      className="flex items-center gap-2 text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={editMember.role_keys.includes(r.key)}
                        onChange={() =>
                          setEditMember((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  role_keys: prev.role_keys.includes(r.key)
                                    ? prev.role_keys.filter((x) => x !== r.key)
                                    : [...prev.role_keys, r.key],
                                }
                              : null,
                          )
                        }
                        className="accent-[#0F3E2E]"
                      />
                      <span>{r.name_ar}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditMember(null)}>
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

      {/* One-time Setup Link Modal */}
      <Modal
        open={generatedLink !== null}
        onClose={() => setGeneratedLink(null)}
        title="رابط إعداد كلمة المرور الآمن (لمرة واحدة)"
      >
        <div className="space-y-4 text-xs">
          <p className="text-[#575B58]">
            أرسل هذا الرابط للموظف عبر قناة تواصل آمنة ليقوم بتعيين كلمة المرور الخاصة به مباشرة:
          </p>
          <div
            dir="ltr"
            className="break-all rounded-xl border border-[#E2DDD0] bg-white p-3 font-mono text-[11px]"
          >
            {generatedLink}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="gold"
              onClick={() => {
                if (generatedLink) {
                  navigator.clipboard.writeText(generatedLink);
                  toast.success("تم نسخ الرابط");
                }
              }}
            >
              <Copy className="h-3.5 w-3.5" />
              <span>نسخ الرابط</span>
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
