"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission, requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { errResult, okResult, type ActionResult } from "@/lib/errors";
import type { AttendanceRecord, LocationStatus, RequestStatus } from "@/lib/types";

const geoActionSchema = z.object({
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  accuracy: z.number().min(0).nullable().optional(),
  location_status: z.enum(["verified", "denied", "unavailable"]),
  reason: z.string().trim().max(500).nullable().optional(),
});

export async function checkInAction(
  input: z.infer<typeof geoActionSchema>,
): Promise<ActionResult<AttendanceRecord>> {
  try {
    await requireSession();
    const parsed = geoActionSchema.safeParse(input);
    if (!parsed.success) return errResult("بيانات الموقع غير صالحة");

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("attendance_check_in", {
      p_lat: parsed.data.lat ?? null,
      p_lng: parsed.data.lng ?? null,
      p_accuracy: parsed.data.accuracy ?? null,
      p_location_status: parsed.data.location_status as LocationStatus,
      p_reason: parsed.data.reason ?? null,
    });
    if (error) return errResult(error);

    revalidatePath("/");
    revalidatePath("/attendance");
    return okResult(data as AttendanceRecord);
  } catch (e) {
    return errResult(e);
  }
}

export async function checkOutAction(
  input: z.infer<typeof geoActionSchema>,
): Promise<ActionResult<AttendanceRecord>> {
  try {
    await requireSession();
    const parsed = geoActionSchema.safeParse(input);
    if (!parsed.success) return errResult("بيانات الموقع غير صالحة");

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("attendance_check_out", {
      p_lat: parsed.data.lat ?? null,
      p_lng: parsed.data.lng ?? null,
      p_accuracy: parsed.data.accuracy ?? null,
      p_location_status: parsed.data.location_status as LocationStatus,
      p_reason: parsed.data.reason ?? null,
    });
    if (error) return errResult(error);

    revalidatePath("/");
    revalidatePath("/attendance");
    return okResult(data as AttendanceRecord);
  } catch (e) {
    return errResult(e);
  }
}

const exceptionSchema = z.object({
  work_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  exception_type: z.enum([
    "location_denied",
    "missed_check_in",
    "missed_check_out",
    "other",
  ]),
  reason: z.string().trim().min(5, "يرجى كتابة سبب واضح").max(1000),
});

export async function submitAttendanceExceptionAction(
  input: z.infer<typeof exceptionSchema>,
): Promise<ActionResult> {
  try {
    const ctx = await requireSession();
    const parsed = exceptionSchema.safeParse(input);
    if (!parsed.success) return errResult(parsed.error.issues[0]?.message);

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("attendance_exceptions").insert({
      user_id: ctx.userId,
      work_date: parsed.data.work_date,
      exception_type: parsed.data.exception_type,
      reason: parsed.data.reason,
    });
    if (error) return errResult(error);

    revalidatePath("/attendance");
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}

export async function reviewAttendanceExceptionAction(
  exceptionId: string,
  decision: RequestStatus,
  note?: string,
): Promise<ActionResult> {
  try {
    await requirePermission("attendance.correct");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("review_attendance_exception", {
      p_exception: exceptionId,
      p_decision: decision,
      p_note: note?.trim() || null,
    });
    if (error) return errResult(error);
    revalidatePath("/attendance");
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}

const correctionSchema = z.object({
  user_id: z.string().uuid(),
  work_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  check_in_time: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  check_out_time: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  reason: z.string().trim().min(4, "يرجى كتابة سبب التصحيح").max(500),
});

function cairoLocalToIso(dateStr: string, timeStr?: string | null): string | null {
  if (!timeStr) return null;
  // Determine Africa/Cairo offset dynamically for the given date
  const probe = new Date(`${dateStr}T12:00:00Z`);
  const cairoStr = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Cairo",
    timeZoneName: "shortOffset",
  }).format(probe);
  const match = cairoStr.match(/GMT([+-]\d{1,2})(?::(\d{2}))?/);
  const hours = match ? Number(match[1]) : 2;
  const mins = match && match[2] ? Number(match[2]) : 0;
  const sign = hours >= 0 ? "+" : "-";
  const pad = (n: number) => String(Math.abs(n)).padStart(2, "0");
  const offset = `${sign}${pad(hours)}:${pad(mins)}`;
  return new Date(`${dateStr}T${timeStr}:00${offset}`).toISOString();
}

export async function correctAttendanceAction(
  input: z.infer<typeof correctionSchema>,
): Promise<ActionResult> {
  try {
    await requirePermission("attendance.correct");
    const parsed = correctionSchema.safeParse(input);
    if (!parsed.success) return errResult(parsed.error.issues[0]?.message);

    const checkInIso = cairoLocalToIso(parsed.data.work_date, parsed.data.check_in_time);
    const checkOutIso = cairoLocalToIso(
      parsed.data.work_date,
      parsed.data.check_out_time,
    );

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("attendance_correct", {
      p_user: parsed.data.user_id,
      p_date: parsed.data.work_date,
      p_check_in: checkInIso,
      p_check_out: checkOutIso,
      p_reason: parsed.data.reason,
    });
    if (error) return errResult(error);

    revalidatePath("/attendance");
    revalidatePath("/");
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}

const scheduleSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2, "اسم الجدول مطلوب").max(120),
  working_days: z.array(z.number().int().min(0).max(6)),
  start_time: z.string().regex(/^\d{2}:\d{2}/),
  end_time: z.string().regex(/^\d{2}:\d{2}/),
  grace_minutes: z.number().int().min(0).max(240),
  requires_attendance: z.boolean(),
  requires_daily_report: z.boolean(),
  report_deadline: z.string().regex(/^\d{2}:\d{2}/),
  is_default: z.boolean().optional(),
});

export async function upsertWorkScheduleAction(
  input: z.infer<typeof scheduleSchema>,
): Promise<ActionResult> {
  try {
    await requirePermission("schedules.manage");
    const parsed = scheduleSchema.safeParse(input);
    if (!parsed.success) return errResult(parsed.error.issues[0]?.message);

    const supabase = await createSupabaseServerClient();
    if (parsed.data.is_default) {
      await supabase
        .from("work_schedules")
        .update({ is_default: false })
        .eq("is_default", true);
    }

    const payload = {
      name: parsed.data.name,
      working_days: parsed.data.working_days,
      start_time: parsed.data.start_time.slice(0, 5),
      end_time: parsed.data.end_time.slice(0, 5),
      grace_minutes: parsed.data.grace_minutes,
      requires_attendance: parsed.data.requires_attendance,
      requires_daily_report: parsed.data.requires_daily_report,
      report_deadline: parsed.data.report_deadline.slice(0, 5),
      ...(parsed.data.is_default !== undefined
        ? { is_default: parsed.data.is_default }
        : {}),
    };

    if (parsed.data.id) {
      const { error } = await supabase
        .from("work_schedules")
        .update(payload)
        .eq("id", parsed.data.id);
      if (error) return errResult(error);
    } else {
      const { error } = await supabase.from("work_schedules").insert(payload);
      if (error) return errResult(error);
    }

    revalidatePath("/settings");
    revalidatePath("/attendance");
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}

export async function assignEmployeeScheduleAction(input: {
  user_id: string;
  schedule_id: string;
  effective_from: string;
  effective_to?: string | null;
}): Promise<ActionResult> {
  try {
    const actor = await requirePermission("schedules.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("employee_schedules").upsert(
      {
        user_id: input.user_id,
        schedule_id: input.schedule_id,
        effective_from: input.effective_from,
        effective_to: input.effective_to || null,
        created_by: actor.userId,
      },
      { onConflict: "user_id,effective_from" },
    );
    if (error) return errResult(error);
    revalidatePath("/settings");
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}

export async function addHolidayAction(input: {
  name: string;
  holiday_date: string;
}): Promise<ActionResult> {
  try {
    const actor = await requirePermission("schedules.manage");
    if (!input.name?.trim()) return errResult("اسم العطلة مطلوب");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("holidays").insert({
      name: input.name.trim(),
      holiday_date: input.holiday_date,
      created_by: actor.userId,
    });
    if (error) return errResult(error);
    revalidatePath("/settings");
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}

export async function deleteHolidayAction(id: string): Promise<ActionResult> {
  try {
    await requirePermission("schedules.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("holidays").delete().eq("id", id);
    if (error) return errResult(error);
    revalidatePath("/settings");
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}

export async function addEmployeeLeaveAction(input: {
  user_id: string;
  start_date: string;
  end_date: string;
  leave_type: "annual" | "sick" | "unpaid" | "other";
  notes?: string;
}): Promise<ActionResult> {
  try {
    const actor = await requirePermission("schedules.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("employee_leaves").insert({
      user_id: input.user_id,
      start_date: input.start_date,
      end_date: input.end_date,
      leave_type: input.leave_type,
      notes: input.notes?.trim() || null,
      created_by: actor.userId,
    });
    if (error) return errResult(error);
    revalidatePath("/settings");
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}

export async function deleteEmployeeLeaveAction(id: string): Promise<ActionResult> {
  try {
    await requirePermission("schedules.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("employee_leaves").delete().eq("id", id);
    if (error) return errResult(error);
    revalidatePath("/settings");
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}
