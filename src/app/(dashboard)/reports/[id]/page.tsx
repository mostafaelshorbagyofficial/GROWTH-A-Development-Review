import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ExternalLink } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PrivateFileRow } from "@/components/files/file-upload";
import { DailyReportForm } from "@/components/reports/daily-report-form";
import { ReportReviewActions } from "@/components/reports/report-review-actions";
import { REPORT_STATUS_LABELS } from "@/lib/constants";
import { formatCairoDate, formatCairoDateTime } from "@/lib/utils";
import type { DailyReport } from "@/lib/types";

export default async function ReportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireSession();
  const { id } = await params;
  const supabase = await createSupabaseServerClient();

  const [{ data: reportData }, { data: attachments }, { data: reviews }] =
    await Promise.all([
      supabase
        .from("daily_reports")
        .select(
          "*, author:user_id(full_name, job_title), reviewer:reviewed_by(full_name)",
        )
        .eq("id", id)
        .maybeSingle(),
      supabase
        .from("daily_report_attachments")
        .select("id, storage_path, file_name, size_bytes")
        .eq("report_id", id),
      supabase
        .from("daily_report_reviews")
        .select("id, action, comment, created_at, actor:actor_id(full_name)")
        .eq("report_id", id)
        .order("created_at", { ascending: true }),
    ]);

  if (!reportData) notFound();
  const report = reportData as DailyReport & {
    author?: { full_name?: string; job_title?: string } | null;
    reviewer?: { full_name?: string } | null;
  };

  const isOwner = report.user_id === ctx.userId;
  const isEditable =
    isOwner &&
    (report.status === "draft" || report.status === "revision_required");

  const canReview =
    (!isOwner || ctx.roles.includes("super_admin")) &&
    (ctx.roles.includes("super_admin") || ctx.permissions.has("reports.review"));
  const canApprove =
    (!isOwner || ctx.roles.includes("super_admin")) &&
    (ctx.roles.includes("super_admin") || ctx.permissions.has("reports.approve"));

  const actionLabels: Record<string, string> = {
    submitted: "تم إرسال التقرير",
    under_review: "وضع قيد المراجعة",
    approved: "تم الاعتماد",
    revision_required: "طُلب تعديل",
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/reports"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F3E2E] hover:underline"
        >
          <ArrowRight className="h-3.5 w-3.5" />
          <span>العودة للتقارير اليومية</span>
        </Link>

        <ReportReviewActions
          reportId={report.id}
          currentStatus={report.status}
          canReview={canReview}
          canApprove={canApprove}
        />
      </div>

      {isEditable ? (
        <DailyReportForm
          initialReport={report}
          reportDate={report.report_date}
          userId={ctx.userId}
          attachments={attachments ?? []}
        />
      ) : (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>
                تقرير {report.author?.full_name || "عضو الفريق"} —{" "}
                {formatCairoDate(report.report_date)}
              </CardTitle>
              <p className="mt-0.5 text-xs text-[#575B58]">
                {report.author?.job_title || ""}
                {report.submitted_at
                  ? ` • وقت الإرسال: ${formatCairoDateTime(report.submitted_at)}`
                  : ""}
              </p>
            </div>
            <Badge
              tone={
                report.status === "approved"
                  ? "green"
                  : report.status === "revision_required"
                    ? "danger"
                    : "gold"
              }
            >
              {REPORT_STATUS_LABELS[report.status]}
            </Badge>
          </CardHeader>

          <CardContent className="space-y-4 text-xs sm:text-sm">
            <Section title="ماذا أنجزت اليوم؟" body={report.accomplished} />
            <Section
              title="ما المهام التي لم تكتمل؟"
              body={report.incomplete || "لا يوجد"}
            />
            <Section
              title="ما المشكلات أو المعوقات؟"
              body={report.blockers || "لا يوجد"}
            />
            <Section title="ماذا ستعمل غداً؟" body={report.tomorrow_plan} />

            {report.links.length > 0 && (
              <div>
                <p className="text-xs font-bold text-[#0F3E2E] mb-1.5">
                  روابط الأعمال والملفات:
                </p>
                <div className="flex flex-wrap gap-2">
                  {report.links.map((l, idx) => (
                    <a
                      key={idx}
                      href={l}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E2DDD0] bg-[#FAF8F3] px-3 py-1.5 text-xs font-semibold text-[#0F3E2E] hover:underline"
                    >
                      <span>رابط #{idx + 1}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {(attachments ?? []).length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#0F3E2E]">المرفقات:</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(attachments ?? []).map((a) => (
                    <PrivateFileRow
                      key={a.id}
                      bucket="daily-reports"
                      storagePath={a.storage_path}
                      fileName={a.file_name}
                      sizeBytes={a.size_bytes}
                    />
                  ))}
                </div>
              </div>
            )}

            {report.review_comment && (
              <div className="rounded-xl border border-[#D4AF57] bg-[#F7EFD9]/60 p-4 text-xs">
                <p className="font-bold text-[#151515]">
                  تعليق المراجع ({report.reviewer?.full_name || "الإدارة"}):
                </p>
                <p className="mt-1 text-[#151515] whitespace-pre-wrap">
                  {report.review_comment}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Approval & Review History */}
      <Card>
        <CardHeader>
          <CardTitle>سجل الإرسال والاعتماد</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {(reviews ?? []).length === 0 ? (
            <p className="text-[#575B58]">لا يوجد سجل مراجعات بعد.</p>
          ) : (
            (
              reviews as unknown as {
                id: string;
                action: string;
                comment: string | null;
                created_at: string;
                actor?: { full_name?: string } | null;
              }[]
            ).map((rv) => (
              <div
                key={rv.id}
                className="rounded-lg bg-[#FAF8F3] border border-[#EFECE2] px-3.5 py-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#151515]">
                    {actionLabels[rv.action] ?? rv.action} —{" "}
                    {rv.actor?.full_name || "الموظف"}
                  </span>
                  <span className="text-[11px] text-[#575B58]">
                    {formatCairoDateTime(rv.created_at)}
                  </span>
                </div>
                {rv.comment && (
                  <p className="mt-1 text-[#575B58]">{rv.comment}</p>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Section({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl bg-[#FAF8F3] border border-[#EFECE2] p-4">
      <p className="text-xs font-bold text-[#0F3E2E] mb-1">{title}</p>
      <p className="whitespace-pre-wrap text-[#151515] leading-relaxed">
        {body}
      </p>
    </div>
  );
}
