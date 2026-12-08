"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Edit3, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  FileUploadButton,
  PrivateFileRow,
} from "@/components/files/file-upload";
import {
  registerAttachmentAction,
  upsertProjectAction,
} from "@/lib/actions/projects";
import type {
  Attachment,
  Client,
  PriorityLevel,
  Profile,
  Project,
  ProjectStatus,
} from "@/lib/types";

export function ProjectManageControls({
  project,
  memberIds,
  clients,
  team,
  canManage,
  canAssignAnyManager,
  attachments,
}: {
  project: Project;
  memberIds: string[];
  clients: Pick<Client, "id" | "name">[];
  team: Pick<Profile, "id" | "full_name" | "job_title">[];
  canManage: boolean;
  canAssignAnyManager: boolean;
  attachments: Attachment[];
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const [form, setForm] = React.useState({
    id: project.id,
    name: project.name,
    description: project.description ?? "",
    client_id: project.client_id ?? "",
    manager_id: project.manager_id ?? "",
    start_date: project.start_date ?? "",
    deadline: project.deadline ?? "",
    priority: project.priority as PriorityLevel,
    status: project.status as ProjectStatus,
    member_ids: memberIds,
  });

  function toggleMember(uid: string) {
    setForm((prev) => ({
      ...prev,
      member_ids: prev.member_ids.includes(uid)
        ? prev.member_ids.filter((x) => x !== uid)
        : [...prev.member_ids, uid],
    }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await upsertProjectAction(form);
      if (!res.ok) {
        toast.error(res.error ?? "تعذر حفظ التعديلات");
        return;
      }
      toast.success("تم تحديث بيانات المشروع");
      setOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {canManage && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
            <Edit3 className="h-3.5 w-3.5" />
            <span>تعديل المشروع والفريق</span>
          </Button>

          <FileUploadButton
            bucket="task-attachments"
            pathPrefix={`projects/${project.id}`}
            label="إرفاق ملف للمشروع"
            onUploaded={async (meta) => {
              const res = await registerAttachmentAction({
                bucket: "task-attachments",
                project_id: project.id,
                ...meta,
              });
              if (!res.ok) toast.error(res.error ?? "تعذر ربط الملف");
              else router.refresh();
            }}
          />
        </div>
      )}

      {attachments.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#151515]">مرفقات المشروع:</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {attachments.map((a) => (
              <PrivateFileRow
                key={a.id}
                bucket={a.bucket}
                storagePath={a.storage_path}
                fileName={a.file_name}
                sizeBytes={a.size_bytes}
              />
            ))}
          </div>
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="تعديل المشروع وأعضاء الفريق"
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <Label>اسم المشروع *</Label>
              <Input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>

            <div>
              <Label>العميل</Label>
              <Select
                value={form.client_id}
                onChange={(e) => setForm({ ...form, client_id: e.target.value })}
              >
                <option value="">بدون عميل</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>

            {canAssignAnyManager && (
              <div>
                <Label>مدير المشروع</Label>
                <Select
                  value={form.manager_id}
                  onChange={(e) =>
                    setForm({ ...form, manager_id: e.target.value })
                  }
                >
                  <option value="">غير محدد</option>
                  {team.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <div>
              <Label>تاريخ البداية</Label>
              <Input
                type="date"
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
              />
            </div>

            <div>
              <Label>الموعد النهائي</Label>
              <Input
                type="date"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
              />
            </div>

            <div>
              <Label>الأولوية</Label>
              <Select
                value={form.priority}
                onChange={(e) =>
                  setForm({ ...form, priority: e.target.value as PriorityLevel })
                }
              >
                <option value="low">منخفضة</option>
                <option value="medium">متوسطة</option>
                <option value="high">عالية</option>
                <option value="urgent">عاجلة</option>
              </Select>
            </div>

            <div>
              <Label>حالة المشروع</Label>
              <Select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as ProjectStatus })
                }
              >
                <option value="planning">قيد التخطيط</option>
                <option value="active">نشط</option>
                <option value="on_hold">معلق</option>
                <option value="completed">مكتمل</option>
                <option value="cancelled">ملغي</option>
              </Select>
            </div>
          </div>

          <div>
            <Label>الوصف</Label>
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <div>
            <Label>فريق العمل المشارك</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto rounded-xl border border-[#E2DDD0] bg-white p-3">
              {team.map((u) => (
                <label
                  key={u.id}
                  className="flex items-center gap-2 text-xs cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={form.member_ids.includes(u.id)}
                    onChange={() => toggleMember(u.id)}
                    className="accent-[#0F3E2E]"
                  />
                  <span>{u.full_name}</span>
                  {u.job_title && (
                    <span className="text-[#575B58]">({u.job_title})</span>
                  )}
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>حفظ التغييرات</span>
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
