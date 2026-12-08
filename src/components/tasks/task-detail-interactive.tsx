"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Send,
  CheckCircle2,
  RotateCcw,
  Edit3,
  Loader2,
  ExternalLink,
  MessageSquare,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
  FileUploadButton,
  PrivateFileRow,
} from "@/components/files/file-upload";
import {
  addTaskCommentAction,
  reviewTaskSubmissionAction,
  submitTaskDeliverableAction,
  updateTaskStatusAction,
  upsertTaskAction,
} from "@/lib/actions/tasks";
import { registerAttachmentAction } from "@/lib/actions/projects";
import { SUBMISSION_STATUS_LABELS } from "@/lib/constants";
import { formatCairoDateTime } from "@/lib/utils";
import type {
  Attachment,
  PriorityLevel,
  Profile,
  Task,
  TaskStatus,
  TaskSubmission,
} from "@/lib/types";

export function TaskDetailInteractive({
  task,
  assigneeIds,
  eligibleTeam,
  attachments,
  submissions,
  comments,
  canManage,
  canReview,
  isAssignee,
  currentUserId,
}: {
  task: Task;
  assigneeIds: string[];
  eligibleTeam: Pick<Profile, "id" | "full_name" | "job_title">[];
  attachments: Attachment[];
  submissions: (TaskSubmission & {
    submitter?: { full_name?: string } | null;
    reviewer?: { full_name?: string } | null;
  })[];
  comments: {
    id: string;
    body: string;
    created_at: string;
    author?: { full_name?: string } | null;
  }[];
  canManage: boolean;
  canReview: boolean;
  isAssignee: boolean;
  currentUserId: string;
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = React.useState(false);
  const [submitOpen, setSubmitOpen] = React.useState(false);
  const [reviewTarget, setReviewTarget] = React.useState<{
    id: string;
    decision: "approved" | "revision_required";
  } | null>(null);
  const [reviewComment, setReviewComment] = React.useState("");

  const [workCompleted, setWorkCompleted] = React.useState("");
  const [deliverableDesc, setDeliverableDesc] = React.useState("");
  const [linksText, setLinksText] = React.useState("");
  const [subNotes, setSubNotes] = React.useState("");
  const [uploadedDeliverables, setUploadedDeliverables] = React.useState<
    {
      storage_path: string;
      file_name: string;
      mime_type: string;
      size_bytes: number;
    }[]
  >([]);

  const [commentText, setCommentText] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const [editForm, setEditForm] = React.useState({
    id: task.id,
    title: task.title,
    description: task.description ?? "",
    project_id: task.project_id ?? "",
    client_id: task.client_id ?? "",
    priority: task.priority as PriorityLevel,
    status: task.status as TaskStatus,
    start_date: task.start_date ?? "",
    deadline: task.deadline ? task.deadline.slice(0, 16) : "",
    assignee_ids: assigneeIds,
  });

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await upsertTaskAction(editForm);
      if (!res.ok) {
        toast.error(res.error ?? "تعذر حفظ التعديلات");
        return;
      }
      toast.success("تم تحديث المهمة");
      setEditOpen(false);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitDeliverable(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const links = linksText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const res = await submitTaskDeliverableAction({
        task_id: task.id,
        work_completed: workCompleted,
        deliverable_description: deliverableDesc,
        links,
        notes: subNotes,
      });
      if (!res.ok || !res.data?.submissionId) {
        toast.error(res.error ?? "تعذر إرسال التسليم");
        return;
      }

      for (const f of uploadedDeliverables) {
        await registerAttachmentAction({
          bucket: "task-deliverables",
          task_id: task.id,
          submission_id: res.data.submissionId,
          ...f,
        });
      }

      toast.success("تم تسليم المهمة وإحالتها للمراجعة");
      setSubmitOpen(false);
      setWorkCompleted("");
      setDeliverableDesc("");
      setLinksText("");
      setSubNotes("");
      setUploadedDeliverables([]);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;
    setBusy(true);
    try {
      const res = await reviewTaskSubmissionAction({
        submission_id: reviewTarget.id,
        task_id: task.id,
        decision: reviewTarget.decision,
        comment: reviewComment,
      });
      if (!res.ok) {
        toast.error(res.error ?? "تعذر حفظ المراجعة");
        return;
      }
      toast.success(
        reviewTarget.decision === "approved"
          ? "تم اعتماد التسليم وإغلاق المهمة كمكتملة"
          : "تم إرجاع المهمة للموظف مع ملاحظات التعديل",
      );
      setReviewTarget(null);
      setReviewComment("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleComment(e: React.FormEvent) {
    e.preventDefault();
    if (!commentText.trim()) return;
    setBusy(true);
    try {
      const res = await addTaskCommentAction(task.id, commentText);
      if (!res.ok) {
        toast.error(res.error ?? "تعذر إضافة التعليق");
        return;
      }
      setCommentText("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const refAttachments = attachments.filter((a) => a.bucket === "task-attachments");
  const delivAttachments = attachments.filter(
    (a) => a.bucket === "task-deliverables",
  );

  return (
    <div className="space-y-6">
      {/* Action Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        {isAssignee &&
          (task.status === "todo" || task.status === "revision_required") && (
            <Button
              size="sm"
              variant="primary"
              onClick={async () => {
                const res = await updateTaskStatusAction(task.id, "in_progress");
                if (!res.ok) toast.error(res.error ?? "خطأ");
                else {
                  toast.success("بدأت العمل على المهمة");
                  router.refresh();
                }
              }}
            >
              بدء التنفيذ
            </Button>
          )}

        {isAssignee &&
          !["completed", "cancelled", "under_review"].includes(task.status) && (
            <Button
              size="sm"
              variant="gold"
              onClick={() => setSubmitOpen(true)}
            >
              <Send className="h-3.5 w-3.5" />
              <span>تسليم العمل المنجز للمراجعة</span>
            </Button>
          )}

        {canManage && (
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setEditOpen(true)}
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>تعديل المهمة / إعادة إسناد</span>
            </Button>

            <FileUploadButton
              bucket="task-attachments"
              pathPrefix={`tasks/${task.id}`}
              label="إرفاق ملف مرجعي"
              onUploaded={async (meta) => {
                const res = await registerAttachmentAction({
                  bucket: "task-attachments",
                  task_id: task.id,
                  project_id: task.project_id,
                  ...meta,
                });
                if (!res.ok) toast.error(res.error ?? "خطأ");
                else router.refresh();
              }}
            />
          </>
        )}
      </div>

      {/* Attachments & Deliverable Files */}
      {(refAttachments.length > 0 || delivAttachments.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {refAttachments.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>ملفات المهمة المرجعية</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {refAttachments.map((a) => (
                  <PrivateFileRow
                    key={a.id}
                    bucket={a.bucket}
                    storagePath={a.storage_path}
                    fileName={a.file_name}
                    sizeBytes={a.size_bytes}
                  />
                ))}
              </CardContent>
            </Card>
          )}

          {delivAttachments.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>ملفات التسليمات المرفوعة</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {delivAttachments.map((a) => (
                  <PrivateFileRow
                    key={a.id}
                    bucket={a.bucket}
                    storagePath={a.storage_path}
                    fileName={a.file_name}
                    sizeBytes={a.size_bytes}
                  />
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Submissions & Review History */}
      <Card>
        <CardHeader>
          <CardTitle>تقرير إتمام المهمة والتسليمات ({submissions.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {submissions.length === 0 ? (
            <p className="text-xs text-[#575B58]">
              لم يتم إرسال أي تسليم لهذه المهمة بعد.
            </p>
          ) : (
            submissions.map((sub) => (
              <div
                key={sub.id}
                className="rounded-xl border border-[#EFECE2] bg-[#FAF8F3] p-4 space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-[#151515]">
                      {sub.submitter?.full_name || "الموظف"}
                    </span>
                    <span className="text-[#575B58]">
                      {" "}
                      • {formatCairoDateTime(sub.created_at)}
                    </span>
                  </div>
                  <Badge
                    tone={
                      sub.status === "approved"
                        ? "green"
                        : sub.status === "revision_required"
                          ? "danger"
                          : "gold"
                    }
                  >
                    {SUBMISSION_STATUS_LABELS[sub.status]}
                  </Badge>
                </div>

                <div>
                  <p className="font-semibold text-[#0F3E2E]">ما تم إنجازه:</p>
                  <p className="mt-0.5 whitespace-pre-wrap text-[#151515]">
                    {sub.work_completed}
                  </p>
                </div>

                {sub.deliverable_description && (
                  <div>
                    <p className="font-semibold text-[#0F3E2E]">وصف المخرجات:</p>
                    <p className="mt-0.5 whitespace-pre-wrap text-[#575B58]">
                      {sub.deliverable_description}
                    </p>
                  </div>
                )}

                {sub.links.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {sub.links.map((l, i) => (
                      <a
                        key={i}
                        href={l}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2DDD0] bg-white px-2.5 py-1 font-semibold text-[#0F3E2E] hover:underline"
                      >
                        <span>رابط تسليم #{i + 1}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
                  </div>
                )}

                {sub.notes && (
                  <p className="text-[#575B58]">ملاحظات: {sub.notes}</p>
                )}

                {sub.review_comment && (
                  <div className="rounded-lg border border-[#D4AF57]/60 bg-white p-3">
                    <p className="font-bold text-[#151515]">
                      ملاحظة المراجع ({sub.reviewer?.full_name || "الإدارة"}):
                    </p>
                    <p className="mt-0.5 text-[#575B58]">{sub.review_comment}</p>
                  </div>
                )}

                {canReview &&
                  sub.status === "pending" &&
                  sub.submitted_by !== currentUserId && (
                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() =>
                          setReviewTarget({ id: sub.id, decision: "approved" })
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>اعتماد التسليم</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          setReviewTarget({
                            id: sub.id,
                            decision: "revision_required",
                          })
                        }
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>طلب تعديلات</span>
                      </Button>
                    </div>
                  )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Comments */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-[#0F3E2E]" />
            <CardTitle>التعليقات والنقاش ({comments.length})</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {comments.length > 0 && (
            <div className="space-y-2.5">
              {comments.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl bg-[#FAF8F3] border border-[#EFECE2] px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#151515]">
                      {c.author?.full_name || "عضو"}
                    </span>
                    <span className="text-[11px] text-[#575B58]">
                      {formatCairoDateTime(c.created_at)}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[#151515]">
                    {c.body}
                  </p>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleComment} className="flex gap-2">
            <Input
              placeholder="اكتب تعليقاً أو استفساراً لفريق المهمة..."
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
            />
            <Button type="submit" disabled={busy || !commentText.trim()}>
              إرسال
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Submit Deliverable Modal */}
      <Modal
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        title="تسليم مخرجات المهمة للمراجعة"
        size="lg"
      >
        <form onSubmit={handleSubmitDeliverable} className="space-y-4">
          <div>
            <Label>ملخص العمل المنجز *</Label>
            <Textarea
              required
              value={workCompleted}
              onChange={(e) => setWorkCompleted(e.target.value)}
              placeholder="اشرح ما تم تنفيذه وإكماله في هذه المهمة..."
            />
          </div>
          <div>
            <Label>وصف المخرجات والتسليمات</Label>
            <Textarea
              value={deliverableDesc}
              onChange={(e) => setDeliverableDesc(e.target.value)}
              placeholder="مواصفات الملفات المسلمة، المقاسات، النسخ..."
            />
          </div>
          <div>
            <Label>روابط الأعمال (رابط في كل سطر — يبدأ بـ https://)</Label>
            <Textarea
              dir="ltr"
              className="text-left"
              value={linksText}
              onChange={(e) => setLinksText(e.target.value)}
              placeholder="https://drive.google.com/..."
            />
          </div>
          <div className="space-y-2">
            <Label>رفع ملفات التسليم المباشرة (تُحفظ في خزنة خاصة محمية)</Label>
            <FileUploadButton
              bucket="task-deliverables"
              pathPrefix={`tasks/${task.id}`}
              label="اختيار ورفع ملف تسليم"
              onUploaded={(meta) =>
                setUploadedDeliverables((prev) => [...prev, meta])
              }
            />
            {uploadedDeliverables.length > 0 && (
              <ul className="text-xs text-[#0F3E2E] space-y-1">
                {uploadedDeliverables.map((f, idx) => (
                  <li key={idx}>✓ تم رفع: {f.file_name}</li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <Label>ملاحظات إضافية للمراجع</Label>
            <Input
              value={subNotes}
              onChange={(e) => setSubNotes(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setSubmitOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>إرسال للمراجعة</span>
            </Button>
          </div>
        </form>
      </Modal>

      {/* Review Decision Modal */}
      <Modal
        open={reviewTarget !== null}
        onClose={() => setReviewTarget(null)}
        title={
          reviewTarget?.decision === "approved"
            ? "اعتماد تسليم المهمة"
            : "طلب تعديلات على التسليم"
        }
      >
        <form onSubmit={handleConfirmReview} className="space-y-4">
          <div>
            <Label>
              {reviewTarget?.decision === "revision_required"
                ? "تفاصيل التعديلات المطلوبة *"
                : "ملاحظة الاعتماد (اختياري)"}
            </Label>
            <Textarea
              required={reviewTarget?.decision === "revision_required"}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="اكتب ملاحظاتك الواضحة للموظف..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReviewTarget(null)}>
              إلغاء
            </Button>
            <Button
              type="submit"
              variant={
                reviewTarget?.decision === "approved" ? "primary" : "danger"
              }
              disabled={busy}
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>تأكيد القرار</span>
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Task Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="تعديل المهمة وإعادة الإسناد"
        size="lg"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <Label>عنوان المهمة *</Label>
              <Input
                required
                value={editForm.title}
                onChange={(e) =>
                  setEditForm({ ...editForm, title: e.target.value })
                }
              />
            </div>

            <div>
              <Label>الأولوية</Label>
              <Select
                value={editForm.priority}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    priority: e.target.value as PriorityLevel,
                  })
                }
              >
                <option value="low">منخفضة</option>
                <option value="medium">متوسطة</option>
                <option value="high">عالية</option>
                <option value="urgent">عاجلة</option>
              </Select>
            </div>

            <div>
              <Label>الحالة</Label>
              <Select
                value={editForm.status}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    status: e.target.value as TaskStatus,
                  })
                }
              >
                <option value="todo">قيد الانتظار</option>
                <option value="in_progress">قيد التنفيذ</option>
                <option value="under_review">قيد المراجعة</option>
                <option value="revision_required">مطلوب تعديل</option>
                <option value="completed">مكتملة</option>
                <option value="cancelled">ملغاة</option>
              </Select>
            </div>

            <div>
              <Label>تاريخ البدء</Label>
              <Input
                type="date"
                value={editForm.start_date}
                onChange={(e) =>
                  setEditForm({ ...editForm, start_date: e.target.value })
                }
              />
            </div>

            <div>
              <Label>الموعد النهائي</Label>
              <Input
                type="datetime-local"
                value={editForm.deadline}
                onChange={(e) =>
                  setEditForm({ ...editForm, deadline: e.target.value })
                }
              />
            </div>
          </div>

          <div>
            <Label>الوصف</Label>
            <Textarea
              value={editForm.description}
              onChange={(e) =>
                setEditForm({ ...editForm, description: e.target.value })
              }
            />
          </div>

          <div>
            <Label>الموظفون المكلفون</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto rounded-xl border border-[#E2DDD0] bg-white p-3">
              {eligibleTeam.map((u) => (
                <label
                  key={u.id}
                  className="flex items-center gap-2 text-xs cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={editForm.assignee_ids.includes(u.id)}
                    onChange={() =>
                      setEditForm((prev) => ({
                        ...prev,
                        assignee_ids: prev.assignee_ids.includes(u.id)
                          ? prev.assignee_ids.filter((x) => x !== u.id)
                          : [...prev.assignee_ids, u.id],
                      }))
                    }
                    className="accent-[#0F3E2E]"
                  />
                  <span>{u.full_name}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              إلغاء
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>حفظ التعديلات</span>
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
