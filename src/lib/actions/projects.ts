"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { errResult, okResult, type ActionResult } from "@/lib/errors";

const projectSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2, "اسم المشروع مطلوب").max(180),
  description: z.string().trim().max(4000).nullable().optional(),
  client_id: z.string().uuid().or(z.literal("")).nullable().optional(),
  manager_id: z.string().uuid().or(z.literal("")).nullable().optional(),
  start_date: z.string().or(z.literal("")).nullable().optional(),
  deadline: z.string().or(z.literal("")).nullable().optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  status: z
    .enum(["planning", "active", "on_hold", "completed", "cancelled"])
    .default("planning"),
  member_ids: z.array(z.string().uuid()).optional(),
});

export async function upsertProjectAction(
  input: z.infer<typeof projectSchema>,
): Promise<ActionResult<{ id: string }>> {
  try {
    const actor = await requireSession();
    const parsed = projectSchema.safeParse(input);
    if (!parsed.success) return errResult(parsed.error.issues[0]?.message);

    const supabase = await createSupabaseServerClient();
    const canManageAll =
      actor.roles.includes("super_admin") ||
      actor.permissions.has("projects.update");

    const managerId = parsed.data.manager_id
      ? parsed.data.manager_id
      : canManageAll
        ? null
        : actor.userId;

    const payload = {
      name: parsed.data.name,
      description: parsed.data.description || null,
      client_id: parsed.data.client_id || null,
      manager_id: managerId,
      start_date: parsed.data.start_date || null,
      deadline: parsed.data.deadline || null,
      priority: parsed.data.priority,
      status: parsed.data.status,
    };

    let projectId = parsed.data.id;

    if (projectId) {
      const { error } = await supabase
        .from("projects")
        .update(payload)
        .eq("id", projectId);
      if (error) return errResult(error);
    } else {
      const { data, error } = await supabase
        .from("projects")
        .insert({ ...payload, created_by: actor.userId })
        .select("id")
        .single();
      if (error) return errResult(error);
      projectId = data.id;
    }

    if (parsed.data.member_ids && projectId) {
      const desired = new Set(parsed.data.member_ids);
      if (managerId) desired.add(managerId);

      const { data: current } = await supabase
        .from("project_members")
        .select("user_id")
        .eq("project_id", projectId);
      const existing = new Set((current ?? []).map((m) => m.user_id));

      for (const uid of desired) {
        if (!existing.has(uid)) {
          const { error } = await supabase.from("project_members").insert({
            project_id: projectId,
            user_id: uid,
            added_by: actor.userId,
          });
          if (error) return errResult(error);
        }
      }
      for (const uid of existing) {
        if (!desired.has(uid) && uid !== managerId) {
          const { error } = await supabase
            .from("project_members")
            .delete()
            .eq("project_id", projectId)
            .eq("user_id", uid);
          if (error) return errResult(error);
        }
      }
    }

    revalidatePath("/projects");
    revalidatePath(`/projects/${projectId}`);
    revalidatePath("/");
    return okResult({ id: projectId! });
  } catch (e) {
    return errResult(e);
  }
}

export async function registerAttachmentAction(input: {
  bucket: "task-attachments" | "task-deliverables";
  storage_path: string;
  project_id?: string | null;
  task_id?: string | null;
  submission_id?: string | null;
  file_name: string;
  mime_type?: string | null;
  size_bytes?: number | null;
}): Promise<ActionResult> {
  try {
    const actor = await requireSession();
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("attachments").insert({
      bucket: input.bucket,
      storage_path: input.storage_path,
      project_id: input.project_id || null,
      task_id: input.task_id || null,
      submission_id: input.submission_id || null,
      file_name: input.file_name,
      mime_type: input.mime_type || null,
      size_bytes: input.size_bytes ?? null,
      uploaded_by: actor.userId,
    });
    if (error) return errResult(error);
    if (input.project_id) revalidatePath(`/projects/${input.project_id}`);
    if (input.task_id) revalidatePath(`/tasks/${input.task_id}`);
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}

export async function getSignedDownloadUrlAction(
  bucket:
    | "profile-images"
    | "task-attachments"
    | "task-deliverables"
    | "daily-reports",
  storagePath: string,
): Promise<ActionResult<{ url: string }>> {
  try {
    await requireSession();
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(storagePath, 60 * 15);
    if (error || !data?.signedUrl) return errResult(error ?? "تعذر إنشاء الرابط");
    return okResult({ url: data.signedUrl });
  } catch (e) {
    return errResult(e);
  }
}
