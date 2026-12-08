"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
  Building2,
  Phone,
  Mail,
  Archive,
  Edit3,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Badge,
  Card,
  CardContent,
  EmptyState,
} from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { archiveClientAction, upsertClientAction } from "@/lib/actions/clients";
import { CLIENT_STATUS_LABELS } from "@/lib/constants";
import { formatCairoDate } from "@/lib/utils";
import type { Client, ClientStatus } from "@/lib/types";

export function ClientsView({
  clients,
  projectCountByClient,
  canManage,
}: {
  clients: Client[];
  projectCountByClient: Record<string, number>;
  canManage: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<string>("all");
  const [editing, setEditing] = React.useState<Partial<Client> | null>(null);
  const [saving, setSaving] = React.useState(false);

  const filtered = clients.filter((c) => {
    if (statusFilter !== "all" && c.status !== statusFilter) return false;
    if (statusFilter === "all" && c.status === "archived" && !query) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.company ?? "").toLowerCase().includes(q) ||
      (c.contact_person ?? "").toLowerCase().includes(q) ||
      (c.industry ?? "").toLowerCase().includes(q)
    );
  });

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const res = await upsertClientAction({
        id: editing.id,
        name: editing.name ?? "",
        company: editing.company ?? "",
        contact_person: editing.contact_person ?? "",
        phone: editing.phone ?? "",
        email: editing.email ?? "",
        industry: editing.industry ?? "",
        status: (editing.status as ClientStatus) ?? "active",
        notes: editing.notes ?? "",
      });
      if (!res.ok) {
        toast.error(res.error ?? "تعذر حفظ العميل");
        return;
      }
      toast.success(editing.id ? "تم تحديث بيانات العميل" : "تمت إضافة العميل");
      setEditing(null);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive(client: Client) {
    const nextArchive = client.status !== "archived";
    const res = await archiveClientAction(client.id, nextArchive);
    if (!res.ok) {
      toast.error(res.error ?? "تعذر تنفيذ العملية");
      return;
    }
    toast.success(nextArchive ? "تمت أرشفة العميل" : "تمت استعادة العميل");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#151515]">العملاء</h1>
          <p className="mt-1 text-xs text-[#575B58]">
            إدارة قاعدة عملاء وكالة GROWTH A وسجل مشاريعهم وبيانات التواصل.
          </p>
        </div>

        {canManage && (
          <Button
            onClick={() =>
              setEditing({
                name: "",
                company: "",
                contact_person: "",
                phone: "",
                email: "",
                industry: "",
                status: "active",
                notes: "",
              })
            }
          >
            <Plus className="h-4 w-4" />
            <span>إضافة عميل جديد</span>
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Input
            placeholder="ابحث باسم العميل، الشركة، مسؤول التواصل، أو القطاع..."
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
          <option value="all">العملاء غير المؤرشفين</option>
          <option value="active">نشط</option>
          <option value="lead">عميل محتمل</option>
          <option value="inactive">غير نشط</option>
          <option value="archived">المؤرشفون</option>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-5 w-5" />}
          title="لا يوجد عملاء مطابقون للبحث"
          description="أضف عميلاً جديداً لربط المشاريع والمهام به."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((c) => (
            <Card key={c.id} className="flex flex-col justify-between">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/clients/${c.id}`}
                      className="text-base font-bold text-[#151515] hover:text-[#0F3E2E] truncate block"
                    >
                      {c.name}
                    </Link>
                    <p className="text-xs text-[#575B58] truncate">
                      {c.company || c.industry || "بدون اسم شركة"}
                    </p>
                  </div>
                  <Badge
                    tone={
                      c.status === "active"
                        ? "green"
                        : c.status === "lead"
                          ? "gold"
                          : "neutral"
                    }
                  >
                    {CLIENT_STATUS_LABELS[c.status]}
                  </Badge>
                </div>

                <div className="space-y-1.5 text-xs text-[#575B58]">
                  {c.contact_person && (
                    <p>
                      مسؤول التواصل:{" "}
                      <strong className="text-[#151515]">{c.contact_person}</strong>
                    </p>
                  )}
                  {c.phone && (
                    <p className="flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-[#0F3E2E]" />
                      <span dir="ltr">{c.phone}</span>
                    </p>
                  )}
                  {c.email && (
                    <p className="flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-[#0F3E2E]" />
                      <span dir="ltr" className="truncate">
                        {c.email}
                      </span>
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-[#EFECE2] pt-3 text-xs">
                  <Link
                    href={`/clients/${c.id}`}
                    className="font-semibold text-[#0F3E2E] hover:underline"
                  >
                    المشاريع ({projectCountByClient[c.id] ?? 0}) ←
                  </Link>
                  <span className="text-[11px] text-[#575B58]">
                    أضيف {formatCairoDate(c.created_at)}
                  </span>
                </div>

                {canManage && (
                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => setEditing(c)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>تعديل</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleArchive(c)}
                    >
                      <Archive className="h-3.5 w-3.5" />
                      <span>{c.status === "archived" ? "استعادة" : "أرشفة"}</span>
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.id ? "تعديل بيانات العميل" : "إضافة عميل جديد"}
      >
        {editing && (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>اسم العميل *</Label>
                <Input
                  required
                  value={editing.name ?? ""}
                  onChange={(e) =>
                    setEditing({ ...editing, name: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>الشركة / العلامة التجارية</Label>
                <Input
                  value={editing.company ?? ""}
                  onChange={(e) =>
                    setEditing({ ...editing, company: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>مسؤول التواصل</Label>
                <Input
                  value={editing.contact_person ?? ""}
                  onChange={(e) =>
                    setEditing({ ...editing, contact_person: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>القطاع / الصناعة</Label>
                <Input
                  value={editing.industry ?? ""}
                  onChange={(e) =>
                    setEditing({ ...editing, industry: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>رقم الهاتف</Label>
                <Input
                  dir="ltr"
                  value={editing.phone ?? ""}
                  onChange={(e) =>
                    setEditing({ ...editing, phone: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>البريد الإلكتروني</Label>
                <Input
                  type="email"
                  dir="ltr"
                  value={editing.email ?? ""}
                  onChange={(e) =>
                    setEditing({ ...editing, email: e.target.value })
                  }
                />
              </div>
            </div>

            <div>
              <Label>الحالة</Label>
              <Select
                value={editing.status ?? "active"}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    status: e.target.value as ClientStatus,
                  })
                }
              >
                <option value="active">نشط</option>
                <option value="lead">عميل محتمل</option>
                <option value="inactive">غير نشط</option>
                <option value="archived">مؤرشف</option>
              </Select>
            </div>

            <div>
              <Label>ملاحظات</Label>
              <Textarea
                value={editing.notes ?? ""}
                onChange={(e) =>
                  setEditing({ ...editing, notes: e.target.value })
                }
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditing(null)}>
                إلغاء
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>حفظ العميل</span>
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
