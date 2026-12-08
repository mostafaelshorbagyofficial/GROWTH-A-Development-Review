"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  LayoutGrid,
  List,
  Search,
  CheckSquare,
  Calendar,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, EmptyState } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { updateTaskStatusAction, upsertTaskAction } from "@/lib/actions/tasks";
import { PRIORITY_LABELS, TASK_STATUS_LABELS } from "@/lib/constants";
import { formatCairoDateTime } from "@/lib/utils";
import type {
  Client,
  PriorityLevel,
  Profile,
  Project,
  Task,
  TaskStatus,
} from "@/lib/types";

export interface TaskWithRelations extends Task {
  projects?: { id: string; name: string } | null;
  clients?: { id: string; name: string } | null;
  assignees: { id: string; full_name: string }[];
}

const KANBAN_COLUMNS: TaskStatus[] = [
  "todo",
  "in_progress",
  "under_review",
  "revision_required",
  "completed",
];

export function TasksBoardView({
  tasks,
  projects,
  clients,
  team,
  projectMembersMap,
  canCreate,
  canManageAllProjects,
  currentUserId,
  initialProjectFilter,
}: {
  tasks: TaskWithRelations[];
  projects: Pick<Project, "id" | "name" | "client_id" | "manager_id">[];
  clients: Pick<Client, "id" | "name">[];
  team: Pick<Profile, "id" | "full_name" | "job_title">[];
  projectMembersMap: Record<string, string[]>;
  canCreate: boolean;
  canManageAllProjects: boolean;
  currentUserId: string;
  initialProjectFilter?: string;
}) {
  const router = useRouter();
  const [viewMode, setViewMode] = React.useState<"kanban" | "list">("kanban");
  const [scopeMode, setScopeMode] = React.useState<"all" | "mine">("all");
  const [projectFilter, setProjectFilter] = React.useState(
    initialProjectFilter || "all",
  );
  const [employeeFilter, setEmployeeFilter] = React.useState("all");
  const [query, setQuery] = React.useState("");
  const [openCreate, setOpenCreate] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const manageableProjects = canManageAllProjects
    ? projects
    : projects.filter((p) => p.manager_id === currentUserId);

  const [form, setForm] = React.useState({
    title: "",
    description: "",
    project_id: initialProjectFilter || manageableProjects[0]?.id || "",
    client_id: "",
    priority: "medium" as PriorityLevel,
    start_date: "",
    deadline: "",
    assignee_ids: [] as string[],
  });

  const eligibleAssignees = React.useMemo(() => {
    if (canManageAllProjects || !form.project_id) return team;
    const allowed = new Set(projectMembersMap[form.project_id] ?? []);
    return team.filter((u) => allowed.has(u.id));
  }, [canManageAllProjects, form.project_id, projectMembersMap, team]);

  const filtered = tasks.filter((t) => {
    if (scopeMode === "mine" && !t.assignees.some((a) => a.id === currentUserId)) {
      return false;
    }
    if (projectFilter !== "all" && t.project_id !== projectFilter) return false;
    if (
      employeeFilter !== "all" &&
      !t.assignees.some((a) => a.id === employeeFilter)
    ) {
      return false;
    }
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      t.title.toLowerCase().includes(q) ||
      (t.projects?.name ?? "").toLowerCase().includes(q) ||
      (t.description ?? "").toLowerCase().includes(q)
    );
  });

  function toggleAssignee(uid: string) {
    setForm((prev) => ({
      ...prev,
      assignee_ids: prev.assignee_ids.includes(uid)
        ? prev.assignee_ids.filter((x) => x !== uid)
        : [...prev.assignee_ids, uid],
    }));
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const selectedProj = projects.find((p) => p.id === form.project_id);
      const res = await upsertTaskAction({
        ...form,
        status: "todo",
        client_id: form.client_id || selectedProj?.client_id || "",
      });
      if (!res.ok) {
        toast.error(res.error ?? "تعذر إنشاء المهمة");
        return;
      }
      toast.success("تم إنشاء المهمة وإشعار المكلفين");
      setOpenCreate(false);
      setForm({
        ...form,
        title: "",
        description: "",
        assignee_ids: [],
      });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function quickStatusChange(taskId: string, nextStatus: TaskStatus) {
    const res = await updateTaskStatusAction(taskId, nextStatus);
    if (!res.ok) {
      toast.error(res.error ?? "لا تملك صلاحية تغيير هذه الحالة");
      return;
    }
    toast.success("تم تحديث حالة المهمة");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#151515]">المهام</h1>
          <p className="mt-1 text-xs text-[#575B58]">
            إدارة دورة حياة المهام، الإسناد، التسليمات، والمراجعات عبر عرض اللوحة والقائمة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#E2DDD0] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("kanban")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                viewMode === "kanban"
                  ? "bg-[#0F3E2E] text-[#F8F6F0]"
                  : "text-[#575B58]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>لوحة كانبان</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                viewMode === "list"
                  ? "bg-[#0F3E2E] text-[#F8F6F0]"
                  : "text-[#575B58]"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>قائمة</span>
            </button>
          </div>

          {canCreate && (
            <Button onClick={() => setOpenCreate(true)}>
              <Plus className="h-4 w-4" />
              <span>مهمة جديدة</span>
            </Button>
          )}
        </div>
      </div>

      {/* Filters: All vs My Tasks, Project View, Employee Task View */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Input
            placeholder="بحث في عنوان المهمة أو المشروع..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pr-9"
          />
          <Search className="pointer-events-none absolute right-3 top-3 h-4 w-4 text-[#8A8D8A]" />
        </div>

        <Select
          value={scopeMode}
          onChange={(e) => setScopeMode(e.target.value as "all" | "mine")}
        >
          <option value="all">كل المهام المصرح بها</option>
          <option value="mine">مهامي فقط</option>
        </Select>

        <Select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
        >
          <option value="all">كل المشاريع</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              مشروع: {p.name}
            </option>
          ))}
        </Select>

        <Select
          value={employeeFilter}
          onChange={(e) => setEmployeeFilter(e.target.value)}
        >
          <option value="all">كل أعضاء الفريق</option>
          {team.map((u) => (
            <option key={u.id} value={u.id}>
              الموظف: {u.full_name}
            </option>
          ))}
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="h-5 w-5" />}
          title="لا توجد مهام مطابقة"
          description="جرّب تغيير عوامل التصفية أو إنشاء مهمة جديدة."
        />
      ) : viewMode === "kanban" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3.5 items-start">
          {KANBAN_COLUMNS.map((colStatus) => {
            const colTasks = filtered.filter((t) => t.status === colStatus);
            return (
              <div
                key={colStatus}
                className="rounded-xl border border-[#E2DDD0] bg-[#F1EEE5]/70 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-xs font-bold text-[#151515]">
                    {TASK_STATUS_LABELS[colStatus]}
                  </h2>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#0F3E2E]">
                    {colTasks.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {colTasks.map((t) => {
                    const isAssignee = t.assignees.some(
                      (a) => a.id === currentUserId,
                    );
                    const overdue =
                      t.deadline &&
                      t.status !== "completed" &&
                      new Date(t.deadline).getTime() < Date.now();
                    return (
                      <Card key={t.id} className="p-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={`/tasks/${t.id}`}
                            className="text-xs font-bold text-[#151515] hover:text-[#0F3E2E] leading-snug"
                          >
                            {t.title}
                          </Link>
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
                        </div>

                        {t.projects?.name && (
                          <p className="text-[11px] text-[#0F3E2E] font-medium truncate">
                            {t.projects.name}
                          </p>
                        )}

                        {t.deadline && (
                          <p
                            className={`flex items-center gap-1 text-[11px] ${
                              overdue
                                ? "text-[#9E2A2B] font-bold"
                                : "text-[#575B58]"
                            }`}
                          >
                            <Calendar className="h-3 w-3" />
                            <span>{formatCairoDateTime(t.deadline)}</span>
                          </p>
                        )}

                        <div className="flex flex-wrap gap-1">
                          {t.assignees.map((a) => (
                            <span
                              key={a.id}
                              className="rounded-md bg-[#FAF8F3] border border-[#EFECE2] px-1.5 py-0.5 text-[10px] font-semibold text-[#151515]"
                            >
                              {a.full_name}
                            </span>
                          ))}
                        </div>

                        {isAssignee &&
                          (t.status === "todo" ||
                            t.status === "revision_required") && (
                            <Button
                              size="sm"
                              variant="subtle"
                              className="w-full text-xs h-7"
                              onClick={() =>
                                quickStatusChange(t.id, "in_progress")
                              }
                            >
                              بدء التنفيذ
                            </Button>
                          )}
                      </Card>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#FAF8F3] text-[#575B58] border-b border-[#EFECE2]">
                <tr>
                  <th className="px-4 py-3 font-semibold">المهمة</th>
                  <th className="px-4 py-3 font-semibold">المشروع</th>
                  <th className="px-4 py-3 font-semibold">المكلفون</th>
                  <th className="px-4 py-3 font-semibold">الأولوية</th>
                  <th className="px-4 py-3 font-semibold">الحالة</th>
                  <th className="px-4 py-3 font-semibold">الموعد النهائي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE2]">
                {filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-[#FAF8F3]/60">
                    <td className="px-4 py-3 font-bold">
                      <Link
                        href={`/tasks/${t.id}`}
                        className="text-[#151515] hover:text-[#0F3E2E]"
                      >
                        {t.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-[#575B58]">
                      {t.projects?.name || "—"}
                    </td>
                    <td className="px-4 py-3">
                      {t.assignees.map((a) => a.full_name).join("، ") || "—"}
                    </td>
                    <td className="px-4 py-3">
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
                    </td>
                    <td className="px-4 py-3">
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
                    </td>
                    <td className="px-4 py-3 text-[#575B58]">
                      {formatCairoDateTime(t.deadline)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Create Task Modal */}
      <Modal
        open={openCreate}
        onClose={() => setOpenCreate(false)}
        title="إنشاء مهمة جديدة وإسنادها"
        size="lg"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <Label>عنوان المهمة *</Label>
              <Input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="مثال: مونتاج فيديو الإعلان التشويقي 30 ثانية"
              />
            </div>

            <div>
              <Label>المشروع {canManageAllProjects ? "" : "*"}</Label>
              <Select
                required={!canManageAllProjects}
                value={form.project_id}
                onChange={(e) =>
                  setForm({
                    ...form,
                    project_id: e.target.value,
                    assignee_ids: [],
                  })
                }
              >
                {canManageAllProjects && (
                  <option value="">مهمة عامة (بدون مشروع)</option>
                )}
                {manageableProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label>العميل المرتبط</Label>
              <Select
                value={form.client_id}
                onChange={(e) => setForm({ ...form, client_id: e.target.value })}
              >
                <option value="">تلقائي من المشروع / بدون</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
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
              <Label>تاريخ البدء</Label>
              <Input
                type="date"
                value={form.start_date}
                onChange={(e) =>
                  setForm({ ...form, start_date: e.target.value })
                }
              />
            </div>

            <div className="sm:col-span-2">
              <Label>الموعد النهائي للتسليم</Label>
              <Input
                type="datetime-local"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
              />
            </div>
          </div>

          <div>
            <Label>تفاصيل المهمة والمتطلبات الفنية</Label>
            <Textarea
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
            />
          </div>

          <div>
            <Label>إسناد إلى الموظفين</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto rounded-xl border border-[#E2DDD0] bg-white p-3">
              {eligibleAssignees.length === 0 ? (
                <p className="text-xs text-[#575B58] sm:col-span-2">
                  أضف أعضاءً لفريق المشروع أولاً لتتمكن من إسناد المهام إليهم.
                </p>
              ) : (
                eligibleAssignees.map((u) => (
                  <label
                    key={u.id}
                    className="flex items-center gap-2 text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={form.assignee_ids.includes(u.id)}
                      onChange={() => toggleAssignee(u.id)}
                      className="accent-[#0F3E2E]"
                    />
                    <span>{u.full_name}</span>
                    {u.job_title && (
                      <span className="text-[#575B58]">({u.job_title})</span>
                    )}
                  </label>
                ))
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpenCreate(false)}>
              إلغاء
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>إنشاء وإسناد المهمة</span>
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
