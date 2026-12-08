"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, RotateCcw, Eye, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { reviewDailyReportAction } from "@/lib/actions/reports";

export function ReportReviewActions({
  reportId,
  currentStatus,
  canReview,
  canApprove,
}: {
  reportId: string;
  currentStatus: string;
  canReview: boolean;
  canApprove: boolean;
}) {
  const router = useRouter();
  const [modalDecision, setModalDecision] = React.useState<
    "approved" | "revision_required" | null
  >(null);
  const [comment, setComment] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  if (!["submitted", "under_review"].includes(currentStatus)) {
    return null;
  }

  async function markUnderReview() {
    setBusy(true);
    try {
      const res = await reviewDailyReportAction({
        report_id: reportId,
        decision: "under_review",
      });
      if (!res.ok) toast.error(res.error ?? "خطأ");
      else {
        toast.success("تم وضع التقرير قيد المراجعة");
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function confirmDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!modalDecision) return;
    setBusy(true);
    try {
      const res = await reviewDailyReportAction({
        report_id: reportId,
        decision: modalDecision,
        comment,
      });
      if (!res.ok) {
        toast.error(res.error ?? "تعذر حفظ القرار");
        return;
      }
      toast.success(
        modalDecision === "approved"
          ? "تم اعتماد التقرير اليومي"
          : "تم إرسال طلب التعديل للموظف",
      );
      setModalDecision(null);
      setComment("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canReview && currentStatus === "submitted" && (
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={markUnderReview}
        >
          <Eye className="h-3.5 w-3.5" />
          <span>بدء المراجعة</span>
        </Button>
      )}

      {canApprove && (
        <Button
          size="sm"
          variant="primary"
          disabled={busy}
          onClick={() => setModalDecision("approved")}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>اعتماد التقرير</span>
        </Button>
      )}

      {canReview && (
        <Button
          size="sm"
          variant="danger"
          disabled={busy}
          onClick={() => setModalDecision("revision_required")}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>طلب تعديل</span>
        </Button>
      )}

      <Modal
        open={modalDecision !== null}
        onClose={() => setModalDecision(null)}
        title={
          modalDecision === "approved"
            ? "اعتماد التقرير اليومي"
            : "طلب تعديل على التقرير اليومي"
        }
      >
        <form onSubmit={confirmDecision} className="space-y-4">
          <div>
            <Label>
              {modalDecision === "revision_required"
                ? "ملاحظات التعديل المطلوبة *"
                : "تعليق المراجع (اختياري)"}
            </Label>
            <Textarea
              required={modalDecision === "revision_required"}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalDecision(null)}>
              إلغاء
            </Button>
            <Button
              type="submit"
              variant={modalDecision === "approved" ? "primary" : "danger"}
              disabled={busy}
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>تأكيد</span>
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
