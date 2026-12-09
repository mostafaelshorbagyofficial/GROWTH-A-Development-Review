import type {
  ClientStatus,
  ExceptionType,
  LeaveType,
  LocationStatus,
  PriorityLevel,
  ProjectStatus,
  ReportStatus,
  RequestStatus,
  RoleKey,
  SubmissionStatus,
  TaskStatus,
} from "./types";

export const ROLE_LABELS: Record<RoleKey | string, string> = {
  super_admin: "المدير العام للنظام",
  management: "الإدارة",
  project_manager: "مدير مشروع",
  photographer_videographer: "مصور فوتوغرافي / فيديو",
  video_editor: "مونتير فيديو",
  designer: "مصمم",
  content_creator: "صانع محتوى",
  reel_maker: "صانع ريلز",
  legal_advisor: "مستشار قانوني",
};

export const CLIENT_STATUS_LABELS: Record<ClientStatus, string> = {
  lead: "عميل محتمل",
  active: "نشط",
  inactive: "غير نشط",
  archived: "مؤرشف",
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planning: "قيد التخطيط",
  active: "نشط",
  on_hold: "معلق",
  completed: "مكتمل",
  cancelled: "ملغي",
};

export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  low: "منخفضة",
  medium: "متوسطة",
  high: "عالية",
  urgent: "عاجلة",
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "قيد الانتظار",
  in_progress: "قيد التنفيذ",
  under_review: "قيد المراجعة",
  revision_required: "مطلوب تعديل",
  completed: "مكتملة",
  cancelled: "ملغاة",
};

export const SUBMISSION_STATUS_LABELS: Record<SubmissionStatus, string> = {
  pending: "بانتظار المراجعة",
  approved: "معتمد",
  revision_required: "مطلوب تعديل",
};

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  draft: "مسودة",
  submitted: "مُرسل",
  under_review: "قيد المراجعة",
  approved: "معتمد",
  revision_required: "مطلوب تعديل",
};

export const LOCATION_STATUS_LABELS: Record<LocationStatus, string> = {
  verified: "مسجل بإحداثيات المتصفح",
  denied: "تم رفض إذن الموقع",
  unavailable: "الموقع غير متاح",
};

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  pending: "قيد المراجعة",
  approved: "مقبول",
  rejected: "مرفوض",
};

export const EXCEPTION_TYPE_LABELS: Record<ExceptionType, string> = {
  location_denied: "تعذر مشاركة الموقع الجغرافي",
  missed_check_in: "نسيان تسجيل الحضور",
  missed_check_out: "نسيان تسجيل الانصراف",
  other: "استثناء آخر",
};

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  annual: "إجازة سنوية",
  sick: "إجازة مرضية",
  unpaid: "إجازة بدون راتب",
  other: "إجازة أخرى",
};

export const WEEKDAYS_AR: { dow: number; label: string; short: string }[] = [
  { dow: 0, label: "الأحد", short: "أحد" },
  { dow: 1, label: "الاثنين", short: "اثنين" },
  { dow: 2, label: "الثلاثاء", short: "ثلاثاء" },
  { dow: 3, label: "الأربعاء", short: "أربعاء" },
  { dow: 4, label: "الخميس", short: "خميس" },
  { dow: 5, label: "الجمعة", short: "جمعة" },
  { dow: 6, label: "السبت", short: "سبت" },
];

export const ACTION_LABELS: Record<string, string> = {
  "super_admin.bootstrapped": "تهيئة المدير العام للنظام",
  "user.created": "إنشاء مستخدم جديد",
  "user.updated": "تحديث بيانات مستخدم",
  "user.activated": "تفعيل حساب مستخدم",
  "user.deactivated": "إيقاف حساب مستخدم",
  "user.password_reset": "إرسال رابط إعادة تعيين كلمة المرور",
  "role.assigned": "إسناد دور لمستخدم",
  "role.removed": "إزالة دور من مستخدم",
  "permission.granted": "منح صلاحية لدور",
  "permission.revoked": "سحب صلاحية من دور",
  "attendance.check_in": "تسجيل حضور",
  "attendance.check_out": "تسجيل انصراف",
  "attendance.corrected": "تصحيح إداري لسجل حضور",
  "attendance.exception_reviewed": "مراجعة طلب استثناء حضور",
  "client.created": "إضافة عميل جديد",
  "client.updated": "تعديل بيانات عميل",
  "client.archived": "أرشفة عميل",
  "project.created": "إنشاء مشروع جديد",
  "project.updated": "تعديل بيانات مشروع",
  "project.member_added": "إضافة عضو لفريق المشروع",
  "project.member_removed": "إزالة عضو من فريق المشروع",
  "task.created": "إنشاء مهمة جديدة",
  "task.updated": "تعديل بيانات مهمة",
  "task.assigned": "إسناد مهمة لموظف",
  "task.unassigned": "إلغاء إسناد مهمة",
  "task.status_changed": "تغيير حالة مهمة",
  "task.deadline_changed": "تغيير موعد تسليم مهمة",
  "task.submitted": "تسليم مخرجات مهمة للمراجعة",
  "task.submission_reviewed": "مراجعة تسليم مهمة",
  "report.under_review": "وضع تقرير يومي قيد المراجعة",
  "report.approved": "اعتماد تقرير يومي",
  "report.revision_required": "طلب تعديل على تقرير يومي",
};

export const STORAGE_LIMITS = {
  "profile-images": {
    maxBytes: 5 * 1024 * 1024,
    mimes: ["image/jpeg", "image/png", "image/webp"],
    accept: "image/jpeg,image/png,image/webp",
  },
  "task-attachments": {
    maxBytes: 50 * 1024 * 1024,
    mimes: [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
      "image/svg+xml",
      "video/mp4",
      "video/quicktime",
      "video/webm",
      "application/pdf",
      "application/zip",
      "text/plain",
      "text/csv",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-powerpoint",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ],
    accept:
      "image/*,video/mp4,video/quicktime,video/webm,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip",
  },
  "task-deliverables": {
    maxBytes: 50 * 1024 * 1024,
    mimes: [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
      "image/svg+xml",
      "video/mp4",
      "video/quicktime",
      "video/webm",
      "application/pdf",
      "application/zip",
      "text/plain",
      "text/csv",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-powerpoint",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ],
    accept:
      "image/*,video/mp4,video/quicktime,video/webm,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip",
  },
  "daily-reports": {
    maxBytes: 20 * 1024 * 1024,
    mimes: [
      "image/jpeg",
      "image/png",
      "image/webp",
      "video/mp4",
      "application/pdf",
      "text/plain",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-powerpoint",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ],
    accept: "image/jpeg,image/png,image/webp,video/mp4,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt",
  },
} as const;

export type StorageBucketName = keyof typeof STORAGE_LIMITS;

export function validateUploadFile(bucket: StorageBucketName, file: { size: number; type: string }) {
  const cfg = STORAGE_LIMITS[bucket];
  if (file.size <= 0) {
    return "الملف فارغ";
  }
  if (file.size > cfg.maxBytes) {
    const mb = Math.round(cfg.maxBytes / (1024 * 1024));
    return `حجم الملف يتجاوز الحد المسموح (${mb} ميجابايت)`;
  }
  if (file.type && !(cfg.mimes as readonly string[]).includes(file.type)) {
    return `نوع الملف غير مدعوم (${file.type})`;
  }
  return null;
}
