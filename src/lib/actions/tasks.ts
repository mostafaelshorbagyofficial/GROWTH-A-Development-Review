"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { errResult, okResult, type ActionResult } from "@/lib/errors";
import type { SubmissionStatus, TaskStatus } from "@/lib/types";

const taskSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(2, "عنوان المهمة مطلوب").max(200),
  description: z.string().trim().max(5000).nullable().optional(),
  project_id: z.string().uuid().or(z.literal("")).nullable().optional(),
  client_id: z.string().uuid().or(z.literal("")).nullable().optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  status: z
    .enum([
      "todo",
      "in_progress",
      "under_review",
      "revision_required",
      "completed",
      "cancelled",
    ])
    .default("todo"),
  start_date: z.string().or(z.literal("")).nullable().optional(),
  deadline: z.string().or(z.literal("")).nullable().optional(),
  assignee_ids: z.array(z.string().uuid()).optional(),
});

export async function upsertTaskAction(
  input: z.infer<typeof taskSchema>,
): Promise<ActionResult<{ id: string }>> {
  try {
    const actor = await requireSession();
    const parsed = taskSchema.safeParse(input);
    if (!parsed.success) return errResult(parsed.error.issues[0]?.message);

    const supabase = await createSupabaseServerClient();
    const deadlineIso = parsed.data.deadline
      ? new Date(parsed.data.deadline).toISOString()
      : null;

    const payload = {
      title: parsed.data.title,
      description: parsed.data.description || null,
      project_id: parsed.data.project_id || null,
      client_id: parsed.data.client_id || null,
      priority: parsed.data.priority,
      status: parsed.data.status,
      start_date: parsed.data.start_date || null,
      deadline: deadlineIso,
    };

    let taskId = parsed.data.id;
    if (taskId) {
      const { error } = await supabase
        .from("tasks")
        .update(payload)
        .eq("id", taskId);
      if (error) return errResult(error);
    } else {
      const { data, error } = await supabase
        .from("tasks")
        .insert({ ...payload, created_by: actor.userId })
        .select("id")
        .single();
      if (error) return errResult(error);
      taskId = data.id;
    }

    if (parsed.data.assignee_ids && taskId) {
      const desired = new Set(parsed.data.assignee_ids);
      const { data: current } = await supabase
        .from("task_assignees")
        .select("user_id")
        .eq("task_id", taskId);
      const existing = new Set((current ?? []).map((a) => a.user_id));

      for (const uid of desired) {
        if (!existing.has(uid)) {
          const { error } = await supabase.from("task_assignees").insert({
            task_id: taskId,
            user_id: uid,
            assigned_by: actor.userId,
          });
          if (error) return errResult(error);
        }
      }

      for (const uid of existing) {
        if (!desired.has(uid)) {
          const { error } = await supabase
            .from("task_assignees")
            .delete()
            .eq("task_id", taskId)
            .eq("user_id", uid);
          if (error) return errResult(error);
        }
      }
    }

    revalidatePath("/tasks");
    revalidatePath(`/tasks/${taskId}`);
    if (payload.project_id) revalidatePath(`/projects/${payload.project_id}`);
    revalidatePath("/");
    return okResult({ id: taskId! });
  } catch (e) {
    return errResult(e);
  }
}

export async function updateTaskStatusAction(
  taskId: string,
  status: TaskStatus,
): Promise<ActionResult> {
  try {
    await requireSession();
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("update_task_status", {
      p_task: taskId,
      p_status: status,
    });
    if (error) return errResult(error);
    revalidatePath("/tasks");
    revalidatePath(`/tasks/${taskId}`);
    revalidatePath("/");
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}

export async function addTaskCommentAction(
  taskId: string,
  body: string,
): Promise<ActionResult> {
  try {
    const actor = await requireSession();
    const clean = body.trim();
    if (!clean) return errResult("نص التعليق مطلوب");

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("task_comments").insert({
      task_id: taskId,
      author_id: actor.userId,
      body: clean,
    });
    if (error) return errResult(error);
    revalidatePath(`/tasks/${taskId}`);
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}

export async function submitTaskDeliverableAction(input: {
  task_id: string;
  work_completed: string;
  deliverable_description?: string;
  links?: string[];
  notes?: string;
}): Promise<ActionResult<{ submissionId: string }>> {
  try {
    await requireSession();
    const links = (input.links ?? []).map((l) => l.trim()).filter(Boolean);
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("submit_task", {
      p_task: input.task_id,
      p_work_completed: input.work_completed,
      p_deliverable_description: input.deliverable_description?.trim() || null,
      p_links: links,
      p_notes: input.notes?.trim() || null,
    });
    if (error) return errResult(error);
    revalidatePath(`/tasks/${input.task_id}`);
    revalidatePath("/tasks");
    revalidatePath("/");
    return okResult({ submissionId: data as string });
  } catch (e) {
    return errResult(e);
  }
}

export async function reviewTaskSubmissionAction(input: {
  submission_id: string;
  task_id: string;
  decision: SubmissionStatus;
  comment?: string;
}): Promise<ActionResult> {
  try {
    await requireSession();
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("review_task_submission", {
      p_submission: input.submission_id,
      p_decision: input.decision,
      p_comment: input.comment?.trim() || null,
    });
    if (error) return errResult(error);
    revalidatePath(`/tasks/${input.task_id}`);
    revalidatePath("/tasks");
    revalidatePath("/");
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}
