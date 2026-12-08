"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { errResult, okResult, type ActionResult } from "@/lib/errors";
import type { ReportStatus } from "@/lib/types";

const reportSchema = z.object({
  id: z.string().uuid().optional(),
  report_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  accomplished: z.string().trim().max(6000),
  incomplete: z.string().trim().max(4000).optional().default(""),
  blockers: z.string().trim().max(4000).optional().default(""),
  tomorrow_plan: z.string().trim().max(4000).optional().default(""),
  links: z.array(z.string().trim()).optional().default([]),
  submit: z.boolean().default(false),
});

export async function saveDailyReportAction(
  input: z.infer<typeof reportSchema>,
): Promise<ActionResult<{ id: string }>> {
  try {
    const actor = await requireSession();
    const parsed = reportSchema.safeParse(input);
    if (!parsed.success) return errResult(parsed.error.issues[0]?.message);

    if (parsed.data.submit) {
      if (parsed.data.accomplished.length < 5) {
        return errResult("يرجى توضيح ما أنجزته اليوم قبل إرسال التقرير.");
      }
      if (parsed.data.tomorrow_plan.length < 3) {
        return errResult("يرجى كتابة خطة عمل الغد قبل إرسال التقرير.");
      }
    }

    const cleanLinks = parsed.data.links.filter(Boolean);
    for (const link of cleanLinks) {
      if (!/^https?:\/\//i.test(link)) {
        return errResult("جميع الروابط يجب أن تبدأ بـ http:// أو https://");
      }
    }

    const supabase = await createSupabaseServerClient();
    const status: ReportStatus = parsed.data.submit ? "submitted" : "draft";

    const payload = {
      accomplished: parsed.data.accomplished,
      incomplete: parsed.data.incomplete,
      blockers: parsed.data.blockers,
      tomorrow_plan: parsed.data.tomorrow_plan,
      links: cleanLinks,
      status,
    };

    if (parsed.data.id) {
      const { data, error } = await supabase
        .from("daily_reports")
        .update(payload)
        .eq("id", parsed.data.id)
        .select("id")
        .single();
      if (error) return errResult(error);
      revalidatePath("/reports");
      revalidatePath(`/reports/${data.id}`);
      revalidatePath("/");
      return okResult({ id: data.id });
    } else {
      const { data, error } = await supabase
        .from("daily_reports")
        .insert({
          user_id: actor.userId,
          report_date: parsed.data.report_date,
          ...payload,
        })
        .select("id")
        .single();
      if (error) return errResult(error);
      revalidatePath("/reports");
      revalidatePath(`/reports/${data.id}`);
      revalidatePath("/");
      return okResult({ id: data.id });
    }
  } catch (e) {
    return errResult(e);
  }
}

export async function registerReportAttachmentAction(input: {
  report_id: string;
  storage_path: string;
  file_name: string;
  mime_type?: string | null;
  size_bytes?: number | null;
}): Promise<ActionResult> {
  try {
    const actor = await requireSession();
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.from("daily_report_attachments").insert({
      report_id: input.report_id,
      storage_path: input.storage_path,
      file_name: input.file_name,
      mime_type: input.mime_type || null,
      size_bytes: input.size_bytes ?? null,
      uploaded_by: actor.userId,
    });
    if (error) return errResult(error);
    revalidatePath(`/reports/${input.report_id}`);
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}

export async function reviewDailyReportAction(input: {
  report_id: string;
  decision: "under_review" | "approved" | "revision_required";
  comment?: string;
}): Promise<ActionResult> {
  try {
    await requireSession();
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("review_daily_report", {
      p_report: input.report_id,
      p_decision: input.decision,
      p_comment: input.comment?.trim() || null,
    });
    if (error) return errResult(error);
    revalidatePath("/reports");
    revalidatePath(`/reports/${input.report_id}`);
    revalidatePath("/");
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}
