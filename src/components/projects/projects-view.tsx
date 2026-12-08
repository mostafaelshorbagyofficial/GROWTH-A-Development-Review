"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Search, FolderKanban, Calendar, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, EmptyState } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { upsertProjectAction } from "@/lib/actions/projects";
import { PRIORITY_LABELS, PROJECT_STATUS_LABELS } from "@/lib/constants";
import { formatCairoDate } from "@/lib/utils";
import type {
  Client,
  PriorityLevel,
  Profile,
  Project,
  ProjectStatus,
} from "@/lib/types";

export interface ProjectWithRelations extends Project {
  clients?: { name?: string } | null;
  manager?: { full_name?: string } | null;
  member_ids?: string[];
}

export function ProjectsView({
  projects,
  clients,
  team,
  canCreate,
  canAssignAnyManager,
  currentUserId,
}: {
  projects: ProjectWithRelations[];
  clients: Pick<Client, "id" | "name">[];
  team: Pick<Profile, "id" | "full_name" | "job_title">[];
  canCreate: boolean;
  canAssignAnyManager: boolean;
  currentUserId: string;
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [openCreate, setOpenCreate] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const [form, setForm] = React.useState({
    name: "",
    description: "",
    client_id: "",
    manager_id: currentUserId,
    start_date: "",
    deadline: "",
    priority: "medium" as PriorityLevel,
    status: "planning" as ProjectStatus,
    member_ids: [] as string[],
  });

  const filtered = projects.filter((p) => {
    if (statusFilter !== "all" && p.status !== statusFilter) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      (p.clients?.name ?? "").toLowerCase().includes(q) ||
      (p.description ?? "").toLowerCase().includes(q)
    );
  });

  function toggleMember(uid: string) {
    setForm((prev) => ({
      ...prev,
      member_ids: prev.member_ids.includes(uid)
        ? prev.member_ids.filter((id) => id !== uid)
        : [...prev.member_ids, uid],
    }));
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await upsertProjectAction(form);
      if (!res.ok) {
        toast.error(res.error ?? "تعذر إنشاء المشروع");
        return;
      }
      toast.success("تم إنشاء المشروع بنجاح");
      setOpenCreate(false);
      router.push(`/projects/${res.data!.id}`);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#151515]">المشاريع</h1>
          <p className="mt-1 text-xs text-[#575B58]">
            إدارة مشاريع العملاء، فرق العمل المسندة، نسب الإنجاز، والمواعيد النهائية.
          </p>
        </div>

        {canCreate && (
          <Button onClick={() => setOpenCreate(true)}>
            <Plus className="h-4 w-4" />
            <span>مشروع جديد</span>
          </Button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Input
            placeholder="ابحث باسم المشروع أو العميل..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pr-9"
          />
          <Search className="pointer-events-none absolute right-3 top-3 h-4 w-4 text-[#8A8D8A]" />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="sm:w-48"
        >
          <option value="all">جميع الحالات</option>
          <option value="planning">قيد التخطيط</option>
          <option value="active">نشط</option>
          <option value="on_hold">معلق</option>
          <option value="completed">مكتمل</option>
          <option value="cancelled">ملغي</option>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-5 w-5" />}
          title="لا توجد مشاريع مطابقة"
          description="أنشئ مشروعاً جديداً أو عدّل معايير البحث."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((p) => (
            <Link key={p.id} href={`/projects/${p.id}`}>
              <Card className="h-full hover:border-[#0F3E2E]/45 transition-colors">
                <CardContent className="p-5 space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-[#151515] truncate">
                        {p.name}
                      </h2>
                      <p className="text-xs text-[#575B58]">
                        العميل:{" "}
                        <strong className="text-[#151515]">
                          {p.clients?.name || "داخلي / غير محدد"}
                        </strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge
                        tone={
                          p.priority === "urgent"
                            ? "danger"
                            : p.priority === "high"
                              ? "gold"
                              : "neutral"
                        }
                      >
                        {PRIORITY_LABELS[p.priority]}
                      </Badge>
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
                  </div>

                  {p.description && (
                    <p className="text-xs text-[#575B58] line-clamp-2">
                      {p.description}
                    </p>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#575B58]">نسبة الإنجاز</span>
                      <span className="font-bold text-[#0F3E2E]">{p.progress}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#EFECE2]">
                      <div
                        className="h-full rounded-full bg-[#0F3E2E]"
                        style={{ width: `${p.progress}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFECE2] pt-3 text-xs text-[#575B58]">
                    <span>
                      مدير المشروع:{" "}
                      <strong className="text-[#151515]">
                        {p.manager?.full_name || "غير محدد"}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-[#0F3E2E]" />
                      <span>التسليم: {formatCairoDate(p.deadline)}</span>
                    </span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}

      <Modal
        open={openCreate}
        onClose={() => setOpenCreate(false)}
        title="إنشاء مشروع جديد"
        size="lg"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <Label>اسم المشروع *</Label>
              <Input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="مثال: حملة إطلاق الهوية التسويقية — الربع الأول"
              />
            </div>

            <div>
              <Label>العميل</Label>
              <Select
                value={form.client_id}
                onChange={(e) => setForm({ ...form, client_id: e.target.value })}
              >
                <option value="">مشروع داخلي / بدون عميل</option>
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
                      {u.full_name} {u.job_title ? `(${u.job_title})` : ""}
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
              <Label>الحالة المبدئية</Label>
              <Select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as ProjectStatus })
                }
              >
                <option value="planning">قيد التخطيط</option>
                <option value="active">نشط</option>
                <option value="on_hold">معلق</option>
              </Select>
            </div>
          </div>

          <div>
            <Label>وصف المشروع ونطاق العمل</Label>
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <div>
            <Label>أعضاء فريق المشروع</Label>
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
                  <span className="font-medium text-[#151515]">{u.full_name}</span>
                  {u.job_title && (
                    <span className="text-[#575B58]">({u.job_title})</span>
                  )}
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpenCreate(false)}>
              إلغاء
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>إنشاء المشروع</span>
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
