import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

/**
 * Security & workflow tests that execute the real migrations and verify
 * RLS / RPC authorization with separate user identities.
 */
let t: TestDb;
const U: Record<string, string> = {};
let clientA: string;
let clientB: string;
let p1: string;
let p2: string;
let task1: string;

const BOOTSTRAP_EMAIL = "mostafaelshorbagyofficial@gmail.com";

beforeAll(async () => {
  t = await createTestDb();
  // The bootstrap email receives Super Admin automatically on first creation.
  U.admin = await t.createUser(BOOTSTRAP_EMAIL, undefined, "Owner");
  U.mgmt = await t.createUser("mgmt@test.local", "management");
  U.pm1 = await t.createUser("pm1@test.local", "project_manager");
  U.pm2 = await t.createUser("pm2@test.local", "project_manager");
  U.emp1 = await t.createUser("emp1@test.local", "designer");
  U.emp2 = await t.createUser("emp2@test.local", "video_editor");
  U.emp3 = await t.createUser("emp3@test.local", "photographer_videographer");

  clientA = (await t.as<{ id: string }>(U.mgmt,
    `insert into clients (name, company, created_by) values ('عميل أ', 'Company A', $1) returning id`, [U.mgmt]))[0].id;
  clientB = (await t.as<{ id: string }>(U.mgmt,
    `insert into clients (name, company, created_by) values ('عميل ب', 'Company B', $1) returning id`, [U.mgmt]))[0].id;

  p1 = (await t.as<{ id: string }>(U.mgmt,
    `insert into projects (name, client_id, manager_id, status, created_by) values ('مشروع 1', $1, $2, 'active', $3) returning id`,
    [clientA, U.pm1, U.mgmt]))[0].id;
  p2 = (await t.as<{ id: string }>(U.mgmt,
    `insert into projects (name, client_id, manager_id, status, created_by) values ('مشروع 2', $1, $2, 'active', $3) returning id`,
    [clientB, U.pm2, U.mgmt]))[0].id;
  await t.as(U.pm1, `insert into project_members (project_id, user_id, added_by) values ($1, $2, $3)`, [p1, U.emp1, U.pm1]);
  await t.as(U.pm2, `insert into project_members (project_id, user_id, added_by) values ($1, $2, $3)`, [p2, U.emp2, U.pm2]);
});

describe("authentication & unauthenticated access", () => {
  it("anon cannot read any sensitive table", async () => {
    for (const table of ["profiles", "tasks", "attendance", "daily_reports", "clients", "projects", "activity_logs", "notifications"]) {
      await expect(t.as(null, `select * from ${table}`)).rejects.toThrow(/permission denied/);
    }
  });

  it("anon cannot call workflow RPCs", async () => {
    await expect(t.as(null, `select public.attendance_check_in(30, 31, 5)`)).rejects.toThrow(/permission denied/);
    await expect(t.as(null, `select public.my_permissions()`)).rejects.toThrow(/permission denied/);
  });

  it("authenticated user without a profile gets no permissions", async () => {
    const ghost = "00000000-0000-0000-0000-000000000099";
    const rows = await t.as<{ p: string[] }>(ghost, `select public.my_permissions() as p`);
    expect(rows[0].p).toEqual([]);
  });
});

describe("super admin provisioning", () => {
  it("bootstrap email received the super_admin role", async () => {
    const rows = await t.as<{ r: string[] }>(U.admin, `select public.my_role_keys() as r`);
    expect(rows[0].r).toContain("super_admin");
    const perms = await t.as<{ p: string[] }>(U.admin, `select public.my_permissions() as p`);
    expect(perms[0].p).toContain("settings.manage");
  });

  it("bootstrap is one-time: later users never become super admin automatically", async () => {
    const roles = await t.admin<{ c: number }>(
      `select count(*)::int as c from user_roles ur join roles r on r.id = ur.role_id where r.key = 'super_admin'`);
    expect(roles[0].c).toBe(1);
  });

  it("bootstrap email setting is hidden from regular API reads", async () => {
    const rows = await t.as(U.mgmt, `select * from app_settings where key = 'bootstrap_super_admin_email'`);
    expect(rows).toHaveLength(0);
  });

  it("the last super admin cannot be removed", async () => {
    await expect(t.as(U.admin,
      `delete from user_roles where user_id = $1 and role_id = (select id from roles where key='super_admin')`, [U.admin]))
      .rejects.toThrow(/آخر مدير عام/);
  });
});

describe("privilege escalation", () => {
  it("employee cannot assign themselves a role", async () => {
    await expect(t.as(U.emp1,
      `insert into user_roles (user_id, role_id, assigned_by) select $1, id, $1 from roles where key = 'super_admin'`, [U.emp1]))
      .rejects.toThrow(/row-level security/);
    await expect(t.as(U.emp1,
      `insert into user_roles (user_id, role_id, assigned_by) select $1, id, $1 from roles where key = 'project_manager'`, [U.emp1]))
      .rejects.toThrow(/row-level security/);
  });

  it("employee cannot change own activation or job title, but can edit own name", async () => {
    await expect(t.as(U.emp1, `update profiles set is_active = false where id = $1`, [U.emp1])).rejects.toThrow();
    await expect(t.as(U.emp1, `update profiles set job_title = 'CEO' where id = $1`, [U.emp1])).rejects.toThrow();
    const r = await t.as<{ full_name: string }>(U.emp1, `update profiles set full_name = 'موظف 1' where id = $1 returning full_name`, [U.emp1]);
    expect(r[0].full_name).toBe("موظف 1");
  });

  it("employee cannot edit another user's profile", async () => {
    const r = await t.as(U.emp1, `update profiles set full_name = 'x' where id = $1 returning id`, [U.emp2]);
    expect(r).toHaveLength(0);
  });

  it("management cannot grant super_admin or management roles", async () => {
    await expect(t.as(U.mgmt,
      `insert into user_roles (user_id, role_id, assigned_by) select $1, id, $2 from roles where key = 'super_admin'`, [U.emp3, U.mgmt]))
      .rejects.toThrow(/row-level security/);
    await expect(t.as(U.mgmt,
      `insert into user_roles (user_id, role_id, assigned_by) select $1, id, $2 from roles where key = 'management'`, [U.emp3, U.mgmt]))
      .rejects.toThrow(/row-level security/);
  });

  it("management can assign operational roles to others but not to themselves", async () => {
    await t.as(U.mgmt,
      `insert into user_roles (user_id, role_id, assigned_by) select $1, id, $2 from roles where key = 'content_creator'`, [U.emp3, U.mgmt]);
    await expect(t.as(U.mgmt,
      `insert into user_roles (user_id, role_id, assigned_by) select $1, id, $1 from roles where key = 'project_manager'`, [U.mgmt]))
      .rejects.toThrow(/row-level security/);
  });

  it("client-supplied assigned_by must match the caller", async () => {
    await expect(t.as(U.mgmt,
      `insert into user_roles (user_id, role_id, assigned_by) select $1, id, $2 from roles where key = 'designer'`, [U.emp3, U.admin]))
      .rejects.toThrow(/row-level security/);
  });

  it("only super admin can change role permissions", async () => {
    await expect(t.as(U.mgmt,
      `insert into role_permissions (role_id, permission_id)
       select r.id, p.id from roles r, permissions p where r.key='management' and p.key='settings.manage'`))
      .rejects.toThrow(/row-level security/);
    await t.as(U.admin,
      `insert into role_permissions (role_id, permission_id)
       select r.id, p.id from roles r, permissions p where r.key='designer' and p.key='clients.view'`);
    const perms = await t.as<{ p: string[] }>(U.emp1, `select public.my_permissions() as p`);
    expect(perms[0].p).toContain("clients.view");
    await t.as(U.admin,
      `delete from role_permissions where role_id = (select id from roles where key='designer')
       and permission_id = (select id from permissions where key='clients.view')`);
    const logs = await t.admin<{ c: number }>(`select count(*)::int as c from activity_logs where action in ('permission.granted','permission.revoked')`);
    expect(logs[0].c).toBeGreaterThanOrEqual(2);
  });

  it("management cannot deactivate or edit the super admin", async () => {
    await expect(t.as(U.mgmt, `update profiles set is_active = false where id = $1`, [U.admin])).rejects.toThrow(/المدير العام/);
  });

  it("internal helpers (log_activity, notify, run_scheduled_jobs) are not callable by users", async () => {
    await expect(t.as(U.emp1, `select public.log_activity('x','y',null,'{}')`)).rejects.toThrow(/permission denied/);
    await expect(t.as(U.emp1, `select public.notify($1,'t','x')`, [U.emp2])).rejects.toThrow(/permission denied/);
    await expect(t.as(U.emp1, `select public.run_scheduled_jobs()`)).rejects.toThrow();
  });
});

describe("clients & projects scope", () => {
  it("employee cannot create clients", async () => {
    await expect(t.as(U.emp1, `insert into clients (name, created_by) values ('x', $1)`, [U.emp1])).rejects.toThrow(/row-level security/);
  });

  it("employee sees only clients of their projects", async () => {
    const rows = await t.as<{ id: string }>(U.emp1, `select id from clients`);
    expect(rows.map((r) => r.id)).toEqual([clientA]);
  });

  it("employee sees only projects they belong to", async () => {
    const rows = await t.as<{ id: string }>(U.emp1, `select id from projects`);
    expect(rows.map((r) => r.id)).toEqual([p1]);
  });

  it("project manager cannot modify a project they don't manage", async () => {
    const r = await t.as(U.pm1, `update projects set name = 'hijack' where id = $1 returning id`, [p2]);
    expect(r).toHaveLength(0);
    const ok = await t.as(U.pm1, `update projects set description = 'تحديث' where id = $1 returning id`, [p1]);
    expect(ok).toHaveLength(1);
  });

  it("project manager cannot create a project managed by someone else", async () => {
    await expect(t.as(U.pm1,
      `insert into projects (name, manager_id, created_by) values ('x', $1, $2)`, [U.pm2, U.pm1])).rejects.toThrow(/row-level security/);
    const r = await t.as<{ id: string }>(U.pm1,
      `insert into projects (name, manager_id, created_by) values ('مشروع PM', $1, $2) returning id`, [U.pm1, U.pm1]);
    expect(r).toHaveLength(1);
  });

  it("project manager cannot add members to another manager's project", async () => {
    await expect(t.as(U.pm1, `insert into project_members (project_id, user_id) values ($1, $2)`, [p2, U.emp1]))
      .rejects.toThrow(/row-level security/);
  });

  it("clients cannot be hard-deleted through the API", async () => {
    const r = await t.as(U.mgmt, `delete from clients where id = $1 returning id`, [clientB]);
    expect(r).toHaveLength(0);
  });
});

describe("task workflow", () => {
  it("PM creates and assigns a task within their project", async () => {
    task1 = (await t.as<{ id: string }>(U.pm1,
      `insert into tasks (title, project_id, client_id, created_by, priority, deadline)
       values ('تصميم بوستر', $1, $2, $3, 'high', now() + interval '2 days') returning id`, [p1, clientA, U.pm1]))[0].id;
    await t.as(U.pm1, `insert into task_assignees (task_id, user_id, assigned_by) values ($1, $2, $3)`, [task1, U.emp1, U.pm1]);
  });

  it("PM cannot assign a task to a non-member, nor create tasks in another project", async () => {
    await expect(t.as(U.pm1, `insert into task_assignees (task_id, user_id, assigned_by) values ($1, $2, $3)`, [task1, U.emp2, U.pm1]))
      .rejects.toThrow(/row-level security/);
    await expect(t.as(U.pm1, `insert into tasks (title, project_id, created_by) values ('x', $1, $2)`, [p2, U.pm1]))
      .rejects.toThrow(/row-level security/);
  });

  it("assignee is notified; other employees cannot see the task", async () => {
    const n = await t.as<{ type: string }>(U.emp1, `select type from notifications where entity_id = $1`, [task1]);
    expect(n.map((x) => x.type)).toContain("task_assigned");
    expect(await t.as(U.emp2, `select id from tasks where id = $1`, [task1])).toHaveLength(0);
    expect(await t.as(U.emp2, `select * from notifications where user_id = $1`, [U.emp1])).toHaveLength(0);
  });

  it("assignee cannot edit task fields directly or self-complete", async () => {
    const r = await t.as(U.emp1, `update tasks set title = 'x', status = 'completed' where id = $1 returning id`, [task1]);
    expect(r).toHaveLength(0);
    await expect(t.as(U.emp1, `select update_task_status($1, 'completed')`, [task1])).rejects.toThrow(/لا يمكنك/);
    await t.as(U.emp1, `select update_task_status($1, 'in_progress')`, [task1]);
  });

  it("non-assignee cannot submit; assignee submission moves task to review", async () => {
    await expect(t.as(U.emp2, `select submit_task($1, 'done')`, [task1])).rejects.toThrow();
    await expect(t.as(U.emp1, `select submit_task($1, 'done', null, array['javascript:alert(1)'])`, [task1])).rejects.toThrow(/http/);
    await t.as(U.emp1, `select submit_task($1, 'أنجزت التصميم', 'ملف نهائي', array['https://drive.example.com/x'])`, [task1]);
    const s = await t.admin<{ status: string }>(`select status from tasks where id = $1`, [task1]);
    expect(s[0].status).toBe("under_review");
  });

  it("reviewers must be authorized and cannot review their own submission", async () => {
    const sub = (await t.admin<{ id: string }>(`select id from task_submissions where task_id = $1`, [task1]))[0].id;
    await expect(t.as(U.emp1, `select review_task_submission($1, 'approved')`, [sub])).rejects.toThrow();
    await expect(t.as(U.pm2, `select review_task_submission($1, 'approved')`, [sub])).rejects.toThrow(/صلاحية/);
    await expect(t.as(U.pm1, `select review_task_submission($1, 'revision_required', '')`, [sub])).rejects.toThrow(/التعديلات/);
    await t.as(U.pm1, `select review_task_submission($1, 'revision_required', 'يرجى تكبير الشعار')`, [sub]);
    const s = await t.admin<{ status: string }>(`select status from tasks where id = $1`, [task1]);
    expect(s[0].status).toBe("revision_required");
  });

  it("resubmission and approval completes the task and updates project progress", async () => {
    await t.as(U.emp1, `select submit_task($1, 'تم التعديل')`, [task1]);
    const sub = (await t.admin<{ id: string }>(`select id from task_submissions where task_id = $1 and status = 'pending'`, [task1]))[0].id;
    await t.as(U.pm1, `select review_task_submission($1, 'approved', 'ممتاز')`, [sub]);
    const s = await t.admin<{ status: string; completed_at: string | null }>(`select status, completed_at from tasks where id = $1`, [task1]);
    expect(s[0].status).toBe("completed");
    expect(s[0].completed_at).not.toBeNull();
    const p = await t.admin<{ progress: number }>(`select progress from projects where id = $1`, [p1]);
    expect(p[0].progress).toBe(100);
    const n = await t.as<{ title: string }>(U.emp1, `select title from notifications where type = 'submission_reviewed'`);
    expect(n.length).toBeGreaterThanOrEqual(2);
  });

  it("comments: identity cannot be spoofed and outsiders cannot comment", async () => {
    await expect(t.as(U.emp1, `insert into task_comments (task_id, author_id, body) values ($1, $2, 'hi')`, [task1, U.emp2]))
      .rejects.toThrow(/row-level security/);
    await expect(t.as(U.emp2, `insert into task_comments (task_id, author_id, body) values ($1, $2, 'hi')`, [task1, U.emp2]))
      .rejects.toThrow(/row-level security/);
    await t.as(U.emp1, `insert into task_comments (task_id, author_id, body) values ($1, $2, 'شكراً')`, [task1, U.emp1]);
  });

  it("task history is recorded in the audit log", async () => {
    const logs = await t.as<{ action: string }>(U.emp1, `select action from activity_logs where entity_type='task' and entity_id = $1`, [task1]);
    const actions = logs.map((l) => l.action);
    expect(actions).toEqual(expect.arrayContaining(["task.created", "task.assigned", "task.submitted", "task.submission_reviewed", "task.status_changed"]));
  });

  it("deadline change notifies assignees", async () => {
    await t.as(U.pm1, `update tasks set deadline = now() + interval '5 days' where id = $1`, [task1]);
    const n = await t.as(U.emp1, `select id from notifications where type = 'task_deadline_changed' and entity_id = $1`, [task1]);
    expect(n.length).toBe(1);
  });
});

describe("attendance", () => {
  it("check-in records server time and verified coordinates", async () => {
    const r = await t.as<{ check_in_at: string; check_in_lat: number; check_in_location_status: string }>(U.emp1,
      `select * from attendance_check_in(30.0444, 31.2357, 12)`);
    expect(r[0].check_in_lat).toBeCloseTo(30.0444);
    expect(r[0].check_in_location_status).toBe("verified");
  });

  it("prevents duplicate check-in", async () => {
    await expect(t.as(U.emp1, `select * from attendance_check_in(30.0444, 31.2357, 12)`)).rejects.toThrow(/بالفعل/);
  });

  it("prevents check-out before check-in", async () => {
    await expect(t.as(U.emp2, `select * from attendance_check_out(30, 31, 10)`)).rejects.toThrow(/قبل تسجيل الحضور/);
  });

  it("check-out updates the record once", async () => {
    const r = await t.as<{ check_out_at: string }>(U.emp1, `select * from attendance_check_out(30.0445, 31.2358, 10)`);
    expect(r[0].check_out_at).not.toBeNull();
    await expect(t.as(U.emp1, `select * from attendance_check_out(30, 31, 10)`)).rejects.toThrow(/بالفعل/);
  });

  it("denied location is never stored as verified and opens an exception request", async () => {
    const r = await t.as<{ check_in_lat: number | null; check_in_location_status: string }>(U.emp2,
      `select * from attendance_check_in(30, 31, 5, 'denied', 'رفض المتصفح الإذن')`);
    expect(r[0].check_in_lat).toBeNull();
    expect(r[0].check_in_location_status).toBe("denied");
    const ex = await t.as<{ status: string }>(U.emp2, `select status from attendance_exceptions where user_id = $1`, [U.emp2]);
    expect(ex[0].status).toBe("pending");
  });

  it("missing coordinates downgrade a claimed 'verified' status", async () => {
    const r = await t.as<{ check_in_location_status: string }>(U.emp3, `select * from attendance_check_in(null, null, null, 'verified')`);
    expect(r[0].check_in_location_status).toBe("unavailable");
  });

  it("employees cannot write attendance directly or read others' records", async () => {
    await expect(t.as(U.emp1, `insert into attendance (user_id, work_date) values ($1, current_date - 3)`, [U.emp1])).rejects.toThrow(/permission denied/);
    await expect(t.as(U.emp1, `update attendance set check_in_at = now() - interval '3 hours' where user_id = $1`, [U.emp1])).rejects.toThrow(/permission denied/);
    expect(await t.as(U.emp1, `select * from attendance where user_id = $1`, [U.emp2])).toHaveLength(0);
  });

  it("employees cannot approve their own exception or correct attendance", async () => {
    const ex = (await t.admin<{ id: string }>(`select id from attendance_exceptions where user_id = $1`, [U.emp2]))[0].id;
    await expect(t.as(U.emp2, `select review_attendance_exception($1, 'approved')`, [ex])).rejects.toThrow(/صلاحية/);
    await expect(t.as(U.emp1, `select * from attendance_correct($1, public.cairo_today(), now(), now(), 'x')`, [U.emp2])).rejects.toThrow(/صلاحية/);
    await t.as(U.mgmt, `select review_attendance_exception($1, 'approved', 'تمت المراجعة')`, [ex]);
  });

  it("management corrections are logged with before/after values and notify the employee", async () => {
    await t.as(U.mgmt, `select * from attendance_correct($1, public.cairo_today() - 1,
      ((public.cairo_today() - 1) + time '10:05') at time zone 'Africa/Cairo',
      ((public.cairo_today() - 1) + time '18:00') at time zone 'Africa/Cairo', 'نسي تسجيل الحضور')`, [U.emp1]);
    const log = await t.admin<{ metadata: { before: unknown; after: unknown; reason: string } }>(
      `select metadata from activity_logs where action = 'attendance.corrected' order by created_at desc limit 1`);
    expect(log[0].metadata.reason).toBe("نسي تسجيل الحضور");
    expect(log[0].metadata.after).toBeTruthy();
    const n = await t.as(U.emp1, `select id from notifications where type = 'attendance_update'`);
    expect(n.length).toBeGreaterThan(0);
  });

  it("management can view the daily summary; employees get nothing", async () => {
    const m = await t.as<{ user_id: string; state: string }>(U.mgmt, `select * from attendance_day_summary()`);
    expect(m.length).toBeGreaterThanOrEqual(7);
    expect(m.find((x) => x.user_id === U.emp1)?.state).toMatch(/present|late/);
    expect(await t.as(U.emp1, `select * from attendance_day_summary()`)).toHaveLength(0);
  });
});

describe("flexible schedules", () => {
  it("employees cannot manage schedules or holidays", async () => {
    await expect(t.as(U.emp1, `insert into holidays (name, holiday_date) values ('x', current_date)`)).rejects.toThrow(/row-level security/);
  });

  it("holiday, leave, off-day and working-day resolution follows configuration", async () => {
    const sched = (await t.as<{ id: string }>(U.mgmt,
      `insert into work_schedules (name, working_days, start_time, end_time, grace_minutes)
       values ('كل الأيام', '{0,1,2,3,4,5,6}', '00:00', '23:59', 0) returning id`))[0].id;
    await t.as(U.mgmt, `insert into employee_schedules (user_id, schedule_id, effective_from) values ($1, $2, current_date - 30)`, [U.pm2, sched]);
    expect((await t.admin<{ s: string }>(`select day_status_for($1, current_date) as s`, [U.pm2]))[0].s).toBe("working");

    const none = (await t.as<{ id: string }>(U.mgmt,
      `insert into work_schedules (name, working_days) values ('بدون أيام', '{}') returning id`))[0].id;
    await t.as(U.mgmt, `insert into employee_schedules (user_id, schedule_id, effective_from) values ($1, $2, current_date - 30)`, [U.emp3, none]);
    expect((await t.admin<{ s: string }>(`select day_status_for($1, current_date) as s`, [U.emp3]))[0].s).toBe("off");

    await t.as(U.mgmt, `insert into employee_leaves (user_id, start_date, end_date) values ($1, current_date + 10, current_date + 12)`, [U.pm2]);
    expect((await t.admin<{ s: string }>(`select day_status_for($1, current_date + 11) as s`, [U.pm2]))[0].s).toBe("leave");

    await t.as(U.mgmt, `insert into holidays (name, holiday_date) values ('عطلة', current_date + 20)`);
    expect((await t.admin<{ s: string }>(`select day_status_for($1, current_date + 20) as s`, [U.pm2]))[0].s).toBe("holiday");
  });

  it("lateness is computed from the employee's own schedule", async () => {
    const r = await t.as<{ is_late: boolean; late_minutes: number }>(U.pm2, `select * from attendance_check_in(30, 31, 5)`);
    // schedule starts 00:00 with zero grace → any check-in after 00:01 is late
    const minutes = (await t.admin<{ m: number }>(
      `select extract(hour from (now() at time zone 'Africa/Cairo'))*60 + extract(minute from (now() at time zone 'Africa/Cairo')) as m`))[0].m;
    if (minutes >= 1) {
      expect(r[0].is_late).toBe(true);
      expect(r[0].late_minutes).toBeGreaterThan(0);
    }
  });
});

describe("daily reports", () => {
  let rep: string;

  it("employee creates a draft and cannot spoof ownership or status", async () => {
    await expect(t.as(U.emp1, `insert into daily_reports (user_id, report_date) values ($1, public.cairo_today())`, [U.emp2]))
      .rejects.toThrow(/row-level security/);
    await expect(t.as(U.emp1, `insert into daily_reports (user_id, report_date, status) values ($1, public.cairo_today(), 'approved')`, [U.emp1]))
      .rejects.toThrow(/row-level security/);
    rep = (await t.as<{ id: string }>(U.emp1,
      `insert into daily_reports (user_id, report_date, accomplished, reviewed_by, review_comment)
       values ($1, public.cairo_today(), 'مسودة', $2, 'fake') returning id`, [U.emp1, U.pm1]))[0].id;
    const r = await t.admin<{ reviewed_by: string | null; review_comment: string | null }>(`select reviewed_by, review_comment from daily_reports where id = $1`, [rep]);
    expect(r[0].reviewed_by).toBeNull();
    expect(r[0].review_comment).toBeNull();
  });

  it("only one report per employee per day", async () => {
    await expect(t.as(U.emp1, `insert into daily_reports (user_id, report_date) values ($1, public.cairo_today())`, [U.emp1]))
      .rejects.toThrow(/duplicate key/);
  });

  it("draft is editable; submission stamps time and locks editing", async () => {
    await t.as(U.emp1, `update daily_reports set accomplished = 'أنجزت ٣ تصاميم', tomorrow_plan = 'مراجعة' where id = $1`, [rep]);
    const s = await t.as<{ submitted_at: string }>(U.emp1, `update daily_reports set status = 'submitted' where id = $1 returning submitted_at`, [rep]);
    expect(s[0].submitted_at).not.toBeNull();
    const locked = await t.as(U.emp1, `update daily_reports set accomplished = 'تعديل' where id = $1 returning id`, [rep]);
    expect(locked).toHaveLength(0);
    await expect(t.as(U.emp1, `update daily_reports set status = 'approved' where id = $1`, [rep])).resolves.toBeDefined();
    const st = await t.admin<{ status: string }>(`select status from daily_reports where id = $1`, [rep]);
    expect(st[0].status).toBe("submitted");
  });

  it("other employees cannot read the report; their PM and management can", async () => {
    expect(await t.as(U.emp2, `select id from daily_reports where id = $1`, [rep])).toHaveLength(0);
    expect(await t.as(U.pm2, `select id from daily_reports where id = $1`, [rep])).toHaveLength(0);
    expect(await t.as(U.pm1, `select id from daily_reports where id = $1`, [rep])).toHaveLength(1);
    expect(await t.as(U.mgmt, `select id from daily_reports where id = $1`, [rep])).toHaveLength(1);
  });

  it("revision workflow and approval history", async () => {
    await expect(t.as(U.emp2, `select review_daily_report($1, 'approved')`, [rep])).rejects.toThrow();
    await expect(t.as(U.emp1, `select review_daily_report($1, 'approved')`, [rep])).rejects.toThrow();
    await t.as(U.pm1, `select review_daily_report($1, 'revision_required', 'أضف الروابط')`, [rep]);
    await t.as(U.emp1, `update daily_reports set links = array['https://drive.example.com/y'], status = 'submitted' where id = $1`, [rep]);
    await t.as(U.mgmt, `select review_daily_report($1, 'approved', 'معتمد')`, [rep]);
    const hist = await t.as<{ action: string }>(U.emp1, `select action from daily_report_reviews where report_id = $1 order by created_at`, [rep]);
    expect(hist.map((h) => h.action)).toEqual(["submitted", "revision_required", "submitted", "approved"]);
  });
});

describe("notifications & audit log integrity", () => {
  it("users can mark only their own notifications as read", async () => {
    const before = await t.as<{ c: number }>(U.emp1, `select count(*)::int as c from notifications where read_at is null`);
    expect(before[0].c).toBeGreaterThan(0);
    await expect(t.as(U.emp1, `update notifications set read_at = now()`)).rejects.toThrow(/permission denied/);
    await expect(t.as(U.emp1, `insert into notifications (user_id, type, title) values ($1, 'x', 'y')`, [U.emp2])).rejects.toThrow(/permission denied/);
    await t.as(U.emp1, `select mark_notifications_read()`);
    const after = await t.as<{ c: number }>(U.emp1, `select count(*)::int as c from notifications where read_at is null`);
    expect(after[0].c).toBe(0);
    const emp2Unread = await t.admin<{ c: number }>(`select count(*)::int as c from notifications where user_id = $1 and read_at is null`, [U.emp2]);
    expect(emp2Unread[0].c).toBeGreaterThanOrEqual(0);
  });

  it("audit log is append-only for every API user", async () => {
    for (const u of [U.emp1, U.mgmt, U.admin]) {
      await expect(t.as(u, `delete from activity_logs`)).rejects.toThrow(/permission denied/);
      await expect(t.as(u, `update activity_logs set action = 'x'`)).rejects.toThrow(/permission denied/);
      await expect(t.as(u, `insert into activity_logs (action, entity_type) values ('x','y')`)).rejects.toThrow(/permission denied/);
    }
  });

  it("employees cannot read company-wide audit entries", async () => {
    const rows = await t.as<{ entity_type: string }>(U.emp1, `select entity_type from activity_logs`);
    expect(rows.every((r) => r.entity_type === "task" || r.entity_type === "project")).toBe(true);
    const all = await t.as(U.mgmt, `select id from activity_logs where entity_type = 'user'`);
    expect(all.length).toBeGreaterThan(0);
  });
});

describe("storage policies", () => {
  it("assignee may upload deliverables for their task; others may not", async () => {
    await t.as(U.emp1, `insert into storage.objects (bucket_id, name, owner_id) values ('task-deliverables', $1, $2)`,
      [`tasks/${task1}/final.pdf`, U.emp1]);
    await expect(t.as(U.emp2, `insert into storage.objects (bucket_id, name, owner_id) values ('task-deliverables', $1, $2)`,
      [`tasks/${task1}/evil.pdf`, U.emp2])).rejects.toThrow(/row-level security/);
  });

  it("unauthorized users cannot download task files", async () => {
    expect(await t.as(U.emp2, `select name from storage.objects where bucket_id = 'task-deliverables'`)).toHaveLength(0);
    expect(await t.as(U.pm1, `select name from storage.objects where bucket_id = 'task-deliverables'`)).toHaveLength(1);
  });

  it("daily report files are confined to the owner's folder", async () => {
    await expect(t.as(U.emp1, `insert into storage.objects (bucket_id, name) values ('daily-reports', $1)`, [`${U.emp2}/r/x.pdf`]))
      .rejects.toThrow(/row-level security/);
    await t.as(U.emp1, `insert into storage.objects (bucket_id, name) values ('daily-reports', $1)`, [`${U.emp1}/r/x.pdf`]);
    expect(await t.as(U.emp2, `select name from storage.objects where bucket_id = 'daily-reports'`)).toHaveLength(0);
  });

  it("profile images: own folder only; malformed paths rejected", async () => {
    await expect(t.as(U.emp1, `insert into storage.objects (bucket_id, name) values ('profile-images', $1)`, [`${U.emp2}/a.png`]))
      .rejects.toThrow(/row-level security/);
    await expect(t.as(U.emp1, `insert into storage.objects (bucket_id, name) values ('task-attachments', 'tasks/not-a-uuid/a.png')`))
      .rejects.toThrow(/row-level security/);
  });

  it("buckets are private with size and MIME limits", async () => {
    const b = await t.admin<{ id: string; public: boolean; file_size_limit: number; allowed_mime_types: string[] }>(`select * from storage.buckets order by id`);
    expect(b.map((x) => x.id)).toEqual(["daily-reports", "profile-images", "task-attachments", "task-deliverables"]);
    for (const x of b) {
      expect(x.public).toBe(false);
      expect(x.file_size_limit).toBeGreaterThan(0);
      expect(x.allowed_mime_types.length).toBeGreaterThan(0);
    }
  });
});

describe("deactivation", () => {
  it("deactivated accounts lose all access immediately", async () => {
    await t.as(U.mgmt, `update profiles set is_active = false where id = $1`, [U.emp3]);
    const perms = await t.as<{ p: string[] }>(U.emp3, `select public.my_permissions() as p`);
    expect(perms[0].p).toEqual([]);
    expect(await t.as(U.emp3, `select id from profiles`)).toHaveLength(0);
    await expect(t.as(U.emp3, `select * from attendance_check_in(1, 1, 1)`)).rejects.toThrow(/غير مصرح/);
    const log = await t.admin(`select id from activity_logs where action = 'user.deactivated' and entity_id = $1`, [U.emp3]);
    expect(log).toHaveLength(1);
  });

  it("users cannot deactivate themselves", async () => {
    await expect(t.as(U.mgmt, `update profiles set is_active = false where id = $1`, [U.mgmt])).rejects.toThrow(/حسابك/);
  });
});

describe("dashboard", () => {
  it("management dashboard stats come from real data", async () => {
    const s = await t.as<{ d: Record<string, unknown> }>(U.mgmt, `select dashboard_stats() as d`);
    expect(s[0].d.total_tasks).toBe(1);
    expect(s[0].d.completed_tasks).toBe(1);
    expect(s[0].d.attendance).toBeTruthy();
  });

  it("employee dashboard is scoped to their own data", async () => {
    const s = await t.as<{ d: Record<string, unknown> }>(U.emp2, `select dashboard_stats() as d`);
    expect(s[0].d.total_tasks).toBe(0);
    expect(s[0].d.attendance).toBeNull();
  });
});
