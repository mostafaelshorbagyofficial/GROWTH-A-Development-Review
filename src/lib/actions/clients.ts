"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { errResult, okResult, type ActionResult } from "@/lib/errors";

const clientSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2, "اسم العميل مطلوب").max(160),
  company: z.string().trim().max(160).nullable().optional(),
  contact_person: z.string().trim().max(160).nullable().optional(),
  phone: z.string().trim().max(50).nullable().optional(),
  email: z.string().trim().email("بريد إلكتروني غير صالح").or(z.literal("")).nullable().optional(),
  industry: z.string().trim().max(120).nullable().optional(),
  status: z.enum(["lead", "active", "inactive", "archived"]).default("active"),
  notes: z.string().trim().max(3000).nullable().optional(),
});

export async function upsertClientAction(
  input: z.infer<typeof clientSchema>,
): Promise<ActionResult<{ id: string }>> {
  try {
    const actor = await requirePermission("clients.manage");
    const parsed = clientSchema.safeParse(input);
    if (!parsed.success) return errResult(parsed.error.issues[0]?.message);

    const supabase = await createSupabaseServerClient();
    const payload = {
      name: parsed.data.name,
      company: parsed.data.company || null,
      contact_person: parsed.data.contact_person || null,
      phone: parsed.data.phone || null,
      email: parsed.data.email || null,
      industry: parsed.data.industry || null,
      status: parsed.data.status,
      notes: parsed.data.notes || null,
      archived_at:
        parsed.data.status === "archived" ? new Date().toISOString() : null,
    };

    if (parsed.data.id) {
      const { data, error } = await supabase
        .from("clients")
        .update(payload)
        .eq("id", parsed.data.id)
        .select("id")
        .single();
      if (error) return errResult(error);
      revalidatePath("/clients");
      revalidatePath(`/clients/${data.id}`);
      return okResult({ id: data.id });
    } else {
      const { data, error } = await supabase
        .from("clients")
        .insert({ ...payload, created_by: actor.userId })
        .select("id")
        .single();
      if (error) return errResult(error);
      revalidatePath("/clients");
      return okResult({ id: data.id });
    }
  } catch (e) {
    return errResult(e);
  }
}

export async function archiveClientAction(
  clientId: string,
  archive: boolean,
): Promise<ActionResult> {
  try {
    await requirePermission("clients.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("clients")
      .update({
        status: archive ? "archived" : "active",
        archived_at: archive ? new Date().toISOString() : null,
      })
      .eq("id", clientId);
    if (error) return errResult(error);
    revalidatePath("/clients");
    revalidatePath(`/clients/${clientId}`);
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}
