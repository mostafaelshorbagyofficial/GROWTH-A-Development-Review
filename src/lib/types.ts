export type RoleKey =
  | "super_admin"
  | "management"
  | "project_manager"
  | "photographer_videographer"
  | "video_editor"
  | "designer"
  | "content_creator"
  | "reel_maker"
  | "legal_advisor";

export type PermissionKey =
  | "users.view"
  | "users.create"
  | "users.update"
  | "users.deactivate"
  | "clients.view"
  | "clients.manage"
  | "projects.view"
  | "projects.create"
  | "projects.update"
  | "tasks.view"
  | "tasks.create"
  | "tasks.assign"
  | "tasks.review"
  | "attendance.view"
  | "attendance.correct"
  | "reports.view"
  | "reports.review"
  | "reports.approve"
  | "schedules.manage"
  | "settings.manage"
  | "audit.view";

export type ClientStatus = "lead" | "active" | "inactive" | "archived";
export type ProjectStatus = "planning" | "active" | "on_hold" | "completed" | "cancelled";
export type PriorityLevel = "low" | "medium" | "high" | "urgent";
export type TaskStatus =
  | "todo"
  | "in_progress"
  | "under_review"
  | "revision_required"
  | "completed"
  | "cancelled";
export type SubmissionStatus = "pending" | "approved" | "revision_required";
export type ReportStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "approved"
  | "revision_required";
export type LocationStatus = "verified" | "denied" | "unavailable";
export type RequestStatus = "pending" | "approved" | "rejected";
export type ExceptionType =
  | "location_denied"
  | "missed_check_in"
  | "missed_check_out"
  | "other";
export type LeaveType = "annual" | "sick" | "unpaid" | "other";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  job_title: string | null;
  avatar_path: string | null;
  is_active: boolean;
  must_change_password?: boolean;
  created_at: string;
  updated_at: string;
}

export interface Role {
  id: string;
  key: RoleKey | string;
  name_ar: string;
  description: string | null;
  is_system: boolean;
}

export interface Permission {
  id: string;
  key: PermissionKey | string;
  name_ar: string;
  category: string;
}

export interface Client {
  id: string;
  name: string;
  company: string | null;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  industry: string | null;
  status: ClientStatus;
  notes: string | null;
  archived_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  name: string;
  description: string | null;
  client_id: string | null;
  manager_id: string | null;
  start_date: string | null;
  deadline: string | null;
  priority: PriorityLevel;
  status: ProjectStatus;
  progress: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  title: string;
  description: string | null;
  project_id: string | null;
  client_id: string | null;
  created_by: string | null;
  priority: PriorityLevel;
  status: TaskStatus;
  start_date: string | null;
  deadline: string | null;
  deliverable_links: string[];
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskSubmission {
  id: string;
  task_id: string;
  submitted_by: string;
  work_completed: string;
  deliverable_description: string | null;
  links: string[];
  notes: string | null;
  status: SubmissionStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_comment: string | null;
  created_at: string;
}

export interface Attachment {
  id: string;
  bucket: "task-attachments" | "task-deliverables";
  storage_path: string;
  project_id: string | null;
  task_id: string | null;
  submission_id: string | null;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  uploaded_by: string | null;
  created_at: string;
}

export interface WorkSchedule {
  id: string;
  name: string;
  working_days: number[];
  start_time: string;
  end_time: string;
  grace_minutes: number;
  requires_attendance: boolean;
  requires_daily_report: boolean;
  report_deadline: string;
  is_default: boolean;
}

export interface AttendanceRecord {
  id: string;
  user_id: string;
  work_date: string;
  check_in_at: string | null;
  check_in_lat: number | null;
  check_in_lng: number | null;
  check_in_accuracy: number | null;
  check_in_location_status: LocationStatus | null;
  check_out_at: string | null;
  check_out_lat: number | null;
  check_out_lng: number | null;
  check_out_accuracy: number | null;
  check_out_location_status: LocationStatus | null;
  is_late: boolean;
  late_minutes: number;
  is_corrected: boolean;
  notes: string | null;
}

export interface DailyReport {
  id: string;
  user_id: string;
  report_date: string;
  accomplished: string;
  incomplete: string;
  blockers: string;
  tomorrow_plan: string;
  links: string[];
  status: ReportStatus;
  submitted_at: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_comment: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  entity_type: string | null;
  entity_id: string | null;
  read_at: string | null;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export type ExperienceTier = "super_admin" | "management" | "project_manager" | "employee";

export interface SessionContext {
  userId: string;
  profile: Profile;
  roles: string[];
  permissions: Set<string>;
  tier: ExperienceTier;
}
