"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Save, Send, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Textarea } from "@/components/ui/input";
import {
  FileUploadButton,
  PrivateFileRow,
} from "@/components/files/file-upload";
import {
  registerReportAttachmentAction,
  saveDailyReportAction,
} from "@/lib/actions/reports";
import { REPORT_STATUS_LABELS } from "@/lib/constants";
import type { DailyReport } from "@/lib/types";

export function DailyReportForm({
  initialReport,
  reportDate,
  userId,
  attachments = [],
}: {
  initialReport: DailyReport | null;
  reportDate: string;
  userId: string;
  attachments?: {
    id: string;
    storage_path: string;
    file_name: string;
    size_bytes: number | null;
  }[];
}) {
  const router = useRouter();
  const [reportId, setReportId] = React.useState<string | undefined>(
    initialReport?.id,
  );
  const [accomplished, setAccomplished] = React.useState(
    initialReport?.accomplished ?? "",
  );
  const [incomplete, setIncomplete] = React.useState(
    initialReport?.incomplete ?? "",
  );
  const [blockers, setBlockers] = React.useState(initialReport?.blockers ?? "");
  const [tomorrowPlan, setTomorrowPlan] = React.useState(
    initialReport?.tomorrow_plan ?? "",
  );
  const [linksText, setLinksText] = React.useState(
    (initialReport?.links ?? []).join("\n"),
  );
  const [saving, setSaving] = React.useState<"draft" | "submit" | null>(null);

  const locked =
    initialReport !== null &&
    initialReport.status !== "draft" &&
    initialReport.status !== "revision_required";

  async function persist(submit: boolean) {
    setSaving(submit ? "submit" : "draft");
    try {
      const links = linksText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      const res = await saveDailyReportAction({
        id: reportId,
        report_date: reportDate,
        accomplished,
        incomplete,
        blockers,
        tomorrow_plan: tomorrowPlan,
        links,
        submit,
      });

      if (!res.ok || !res.data?.id) {
        toast.error(res.error ?? "تعذر حفظ التقرير");
        return null;
      }

      setReportId(res.data.id);
      toast.success(
        submit ? "تم إرسال التقرير اليومي للمراجعة" : "تم حفظ المسودة بنجاح",
      );
      router.refresh();
      return res.data.id;
    } finally {
      setSaving(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>التقرير اليومي لتاريخ {reportDate}</CardTitle>
          {initialReport?.review_comment && (
            <p className="mt-1 text-xs text-[#9E2A2B] font-semibold">
              ملاحظة المراجع: {initialReport.review_comment}
            </p>
          )}
        </div>
        <Badge
          tone={
            initialReport?.status === "approved"
              ? "green"
              : initialReport?.status === "revision_required"
                ? "danger"
                : "gold"
          }
        >
          {initialReport
            ? REPORT_STATUS_LABELS[initialReport.status]
            : "مسودة جديدة"}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-4">
        <div>
          <Label>ماذا أنجزت اليوم؟ *</Label>
          <Textarea
            disabled={locked}
            value={accomplished}
            onChange={(e) => setAccomplished(e.target.value)}
            placeholder="اذكر الأعمال والمهام التي أنهيتها اليوم بالتفصيل..."
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label>ما المهام التي لم تكتمل؟</Label>
            <Textarea
              disabled={locked}
              value={incomplete}
              onChange={(e) => setIncomplete(e.target.value)}
              placeholder="المهام الجارية أو المؤجلة ونسبة تقدمها..."
            />
          </div>
          <div>
            <Label>ما المشكلات أو المعوقات؟</Label>
            <Textarea
              disabled={locked}
              value={blockers}
              onChange={(e) => setBlockers(e.target.value)}
              placeholder="أي تأخير في المواد، ملاحظات عميل، أو احتياج تقني..."
            />
          </div>
        </div>

        <div>
          <Label>ماذا ستعمل غداً؟ *</Label>
          <Textarea
            disabled={locked}
            value={tomorrowPlan}
            onChange={(e) => setTomorrowPlan(e.target.value)}
            placeholder="خطة أولويات يوم العمل القادم..."
          />
        </div>

        <div>
          <Label>روابط الأعمال والملفات (رابط في كل سطر — https://)</Label>
          <Textarea
            disabled={locked}
            dir="ltr"
            className="text-left min-h-[72px]"
            value={linksText}
            onChange={(e) => setLinksText(e.target.value)}
            placeholder="https://drive.google.com/..."
          />
        </div>

        <div className="space-y-2">
          <Label>المرفقات المباشرة للتقرير اليومي</Label>
          {!locked && (
            <FileUploadButton
              bucket="daily-reports"
              pathPrefix={`${userId}/${reportId ?? reportDate}`}
              label="رفع ملف مرفق بالتقرير"
              onUploaded={async (meta) => {
                let currentId = reportId;
                if (!currentId) {
                  currentId = (await persist(false)) ?? undefined;
                }
                if (!currentId) return;
                const res = await registerReportAttachmentAction({
                  report_id: currentId,
                  ...meta,
                });
                if (!res.ok) toast.error(res.error ?? "تعذر ربط الملف");
                else router.refresh();
              }}
            />
          )}

          {attachments.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {attachments.map((a) => (
                <PrivateFileRow
                  key={a.id}
                  bucket="daily-reports"
                  storagePath={a.storage_path}
                  fileName={a.file_name}
                  sizeBytes={a.size_bytes}
                />
              ))}
            </div>
          )}
        </div>

        {!locked && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <Button
              variant="outline"
              disabled={saving !== null}
              onClick={() => persist(false)}
            >
              {saving === "draft" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>حفظ كمسودة</span>
            </Button>

            <Button
              variant="primary"
              disabled={saving !== null}
              onClick={() => persist(true)}
            >
              {saving === "submit" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>إرسال التقرير اليومي</span>
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
