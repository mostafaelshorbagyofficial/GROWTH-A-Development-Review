"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getPublicEnv } from "@/lib/env";
import { errResult, okResult, type ActionResult } from "@/lib/errors";

const signInSchema = z.object({
  email: z.string().email("يرجى إدخال بريد إلكتروني صحيح"),
  password: z.string().min(6, "كلمة المرور يجب ألا تقل عن 6 أحرف"),
});

export async function signInAction(input: {
  email: string;
  password: string;
}): Promise<ActionResult> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) {
    return errResult(parsed.error.issues[0]?.message ?? "بيانات غير صالحة");
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email.trim().toLowerCase(),
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return errResult(error ?? "تعذر تسجيل الدخول");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profile && !profile.is_active) {
    await supabase.auth.signOut();
    return errResult("هذا الحساب موقوف حالياً. تواصل مع إدارة النظام.");
  }

  revalidatePath("/", "layout");
  return okResult();
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function requestPasswordResetAction(email: string): Promise<ActionResult> {
  const parsed = z.string().email("يرجى إدخال بريد إلكتروني صحيح").safeParse(email.trim());
  if (!parsed.success) return errResult(parsed.error.issues[0]?.message);

  const env = getPublicEnv();
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.toLowerCase(), {
    redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/auth/reset-password`,
  });
  if (error) return errResult(error);
  return okResult();
}

export async function updatePasswordAction(newPassword: string): Promise<ActionResult> {
  if (!newPassword || newPassword.length < 8) {
    return errResult("كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف.");
  }
  const supabase = await createSupabaseServerClient();
  const { data: userData, error } = await supabase.auth.updateUser({
    password: newPassword,
  });
  if (error) return errResult(error);

  if (userData.user?.id) {
    await supabase
      .from("profiles")
      .update({ must_change_password: false })
      .eq("id", userData.user.id);
  }
  revalidatePath("/", "layout");
  return okResult();
}

const profileSchema = z.object({
  full_name: z.string().trim().min(2, "الاسم الكامل مطلوب").max(120),
  phone: z.string().trim().max(40).optional().nullable(),
  avatar_path: z.string().trim().max(300).optional().nullable(),
});

export async function updateMyProfileAction(
  input: z.infer<typeof profileSchema>,
): Promise<ActionResult> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return errResult(parsed.error.issues[0]?.message);

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return errResult("غير مصرح");

  const updatePayload: Record<string, unknown> = {
    full_name: parsed.data.full_name,
    phone: parsed.data.phone || null,
  };
  if (parsed.data.avatar_path !== undefined) {
    updatePayload.avatar_path = parsed.data.avatar_path;
  }

  const { error } = await supabase
    .from("profiles")
    .update(updatePayload)
    .eq("id", user.id);

  if (error) return errResult(error);
  revalidatePath("/", "layout");
  return okResult();
}
