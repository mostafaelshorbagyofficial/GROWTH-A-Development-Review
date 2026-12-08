import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Building2, Mail, Phone } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
} from "@/components/ui/card";
import {
  CLIENT_STATUS_LABELS,
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
} from "@/lib/constants";
import { formatCairoDate } from "@/lib/utils";
import type { Client, Project } from "@/lib/types";

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireSession();
  const { id } = await params;
  const supabase = await createSupabaseServerClient();

  const [{ data: client }, { data: projects }] = await Promise.all([
    supabase.from("clients").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("projects")
      .select("*")
      .eq("client_id", id)
      .order("created_at", { ascending: false }),
  ]);

  if (!client) notFound();
  const c = client as Client;
  const clientProjects = (projects ?? []) as Project[];

  return (
    <div className="space-y-6">
      <Link
        href="/clients"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F3E2E] hover:underline"
      >
        <ArrowRight className="h-3.5 w-3.5" />
        <span>العودة لقائمة العملاء</span>
      </Link>

      <Card>
        <CardContent className="p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-[#0F3E2E]" />
                <h1 className="text-xl font-bold text-[#151515]">{c.name}</h1>
              </div>
              <p className="mt-1 text-xs text-[#575B58]">
                {c.company || "—"} {c.industry ? `• ${c.industry}` : ""}
              </p>
            </div>
            <Badge tone={c.status === "active" ? "green" : "gold"}>
              {CLIENT_STATUS_LABELS[c.status]}
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-[#EFECE2] pt-4 text-xs">
            <div>
              <p className="text-[#575B58]">مسؤول التواصل</p>
              <p className="mt-0.5 font-bold text-[#151515]">
                {c.contact_person || "—"}
              </p>
            </div>
            <div>
              <p className="text-[#575B58]">الهاتف</p>
              <p className="mt-0.5 font-bold text-[#151515] inline-flex items-center gap-1">
                <Phone className="h-3.5 w-3.5 text-[#0F3E2E]" />
                <span dir="ltr">{c.phone || "—"}</span>
              </p>
            </div>
            <div>
              <p className="text-[#575B58]">البريد الإلكتروني</p>
              <p className="mt-0.5 font-bold text-[#151515] inline-flex items-center gap-1">
                <Mail className="h-3.5 w-3.5 text-[#0F3E2E]" />
                <span dir="ltr">{c.email || "—"}</span>
              </p>
            </div>
          </div>

          {c.notes && (
            <div className="rounded-xl bg-[#FAF8F3] p-4 text-xs text-[#151515]">
              <p className="font-bold text-[#0F3E2E] mb-1">ملاحظات العميل:</p>
              <p className="whitespace-pre-wrap leading-relaxed">{c.notes}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>المشاريع وسجل التعاون ({clientProjects.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {clientProjects.length === 0 ? (
            <EmptyState
              title="لا توجد مشاريع مسجلة لهذا العميل بعد"
              description="يمكنك إنشاء مشروع جديد وربطه بهذا العميل من صفحة المشاريع."
            />
          ) : (
            <div className="divide-y divide-[#EFECE2]">
              {clientProjects.map((p) => (
                <Link
                  key={p.id}
                  href={`/projects/${p.id}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 hover:bg-[#FAF8F3] px-3 rounded-lg"
                >
                  <div>
                    <p className="text-sm font-bold text-[#151515]">{p.name}</p>
                    <p className="text-xs text-[#575B58]">
                      البداية: {formatCairoDate(p.start_date)} • الموعد النهائي:{" "}
                      {formatCairoDate(p.deadline)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone="neutral">{PRIORITY_LABELS[p.priority]}</Badge>
                    <Badge
                      tone={
                        p.status === "active"
                          ? "green"
                          : p.status === "completed"
                            ? "dark"
                            : "gold"
                      }
                    >
                      {PROJECT_STATUS_LABELS[p.status]} ({p.progress}%)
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
