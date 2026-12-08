"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission, requireSession, requireSuperAdmin } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getPublicEnv } from "@/lib/env";
import { errResult, okResult, type ActionResult } from "@/lib/errors";

function hasLocalServiceRole(): boolean {
  return Boolean(
    process.env.SUPABASE_SERVICE_ROLE_KEY &&
      process.env.SUPABASE_SERVICE_ROLE_KEY.length >= 20,
  );
}

const createUserSchema = z.object({
  email: z.string().trim().email("بريد إلكتروني غير صالح"),
  full_name: z.string().trim().min(2, "الاسم مطلوب").max(120),
  job_title: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  role_keys: z.array(z.string()).min(1, "اختر دوراً واحداً على الأقل"),
  mode: z.enum(["invite", "setup_link"]).default("invite"),
});

export async function createUserAction(
  input: z.infer<typeof createUserSchema>,
): Promise<ActionResult<{ userId: string; setupLink?: string }>> {
  try {
    const actor = await requirePermission("users.create");
    const parsed = createUserSchema.safeParse(input);
    if (!parsed.success) return errResult(parsed.error.issues[0]?.message);

    const isSuper = actor.roles.includes("super_admin");
    if (
      !isSuper &&
      parsed.data.role_keys.some((r) => r === "super_admin" || r === "management")
    ) {
      return errResult("فقط المدير العام يمكنه منح دور الإدارة أو المدير العام.");
    }

    const env = getPublicEnv();
    const supabase = await createSupabaseServerClient();
    const email = parsed.data.email.toLowerCase();
    const redirectTo = `${env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/auth/reset-password`;

    let userId: string | undefined;
    let setupLink: string | undefined;

    if (hasLocalServiceRole()) {
      const admin = createSupabaseAdminClient();
      if (parsed.data.mode === "invite") {
        const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
          data: {
            full_name: parsed.data.full_name,
            job_title: parsed.data.job_title || null,
            phone: parsed.data.phone || null,
          },
          redirectTo,
        });
        if (error || !data.user) return errResult(error ?? "تعذر إرسال الدعوة");
        userId = data.user.id;
      } else {
        const { data: created, error: createErr } = await admin.auth.admin.createUser({
          email,
          email_confirm: true,
          user_metadata: {
            full_name: parsed.data.full_name,
            job_title: parsed.data.job_title || null,
            phone: parsed.data.phone || null,
          },
        });
        if (createErr || !created.user) return errResult(createErr ?? "تعذر إنشاء الحساب");
        userId = created.user.id;

        const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
          type: "recovery",
          email,
          options: { redirectTo },
        });
        if (linkErr) return errResult(linkErr);
        setupLink = linkData?.properties?.action_link;
      }
    } else {
      // Delegate securely to deployed Supabase Edge Function `admin-users`
      const { data, error } = await supabase.functions.invoke("admin-users", {
        body: {
          action: "create_user",
          email,
          full_name: parsed.data.full_name,
          job_title: parsed.data.job_title || null,
          phone: parsed.data.phone || null,
          mode: parsed.data.mode,
          redirect_to: redirectTo,
        },
      });
      if (error || !data?.userId) {
        return errResult(data?.error || error?.message || "تعذر إنشاء المستخدم");
      }
      userId = data.userId as string;
      setupLink = data.setupLink as string | undefined;
    }

    const { data: rolesRows, error: rolesErr } = await supabase
      .from("roles")
      .select("id, key")
      .in("key", parsed.data.role_keys);

    if (rolesErr) return errResult(rolesErr);

    for (const r of rolesRows ?? []) {
      const { error: assignErr } = await supabase.from("user_roles").insert({
        user_id: userId,
        role_id: r.id,
        assigned_by: actor.userId,
      });
      if (assignErr) return errResult(assignErr);
    }

    revalidatePath("/team");
    revalidatePath("/");
    return okResult({ userId: userId!, setupLink });
  } catch (e) {
    return errResult(e);
  }
}

const updateEmployeeSchema = z.object({
  user_id: z.string().uuid(),
  full_name: z.string().trim().min(2).max(120),
  job_title: z.string().trim().max(120).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  role_keys: z.array(z.string()).min(1, "يجب إبقاء دور واحد على الأقل"),
});

export async function updateEmployeeAction(
  input: z.infer<typeof updateEmployeeSchema>,
): Promise<ActionResult> {
  try {
    const actor = await requirePermission("users.update");
    const parsed = updateEmployeeSchema.safeParse(input);
    if (!parsed.success) return errResult(parsed.error.issues[0]?.message);

    const supabase = await createSupabaseServerClient();
    const { error: profErr } = await supabase
      .from("profiles")
      .update({
        full_name: parsed.data.full_name,
        job_title: parsed.data.job_title || null,
        phone: parsed.data.phone || null,
      })
      .eq("id", parsed.data.user_id);

    if (profErr) return errResult(profErr);

    if (parsed.data.user_id !== actor.userId || actor.roles.includes("super_admin")) {
      const [{ data: allRoles }, { data: currentRoles }] = await Promise.all([
        supabase.from("roles").select("id, key"),
        supabase
          .from("user_roles")
          .select("role_id")
          .eq("user_id", parsed.data.user_id),
      ]);

      const roleByKey = new Map((allRoles ?? []).map((r) => [r.key, r.id]));
      const desiredIds = new Set(
        parsed.data.role_keys
          .map((k) => roleByKey.get(k))
          .filter((v): v is string => Boolean(v)),
      );
      const existingIds = new Set((currentRoles ?? []).map((r) => r.role_id));

      for (const id of desiredIds) {
        if (!existingIds.has(id)) {
          const { error } = await supabase.from("user_roles").insert({
            user_id: parsed.data.user_id,
            role_id: id,
            assigned_by: actor.userId,
          });
          if (error) return errResult(error);
        }
      }

      for (const id of existingIds) {
        if (!desiredIds.has(id)) {
          const { error } = await supabase
            .from("user_roles")
            .delete()
            .eq("user_id", parsed.data.user_id)
            .eq("role_id", id);
          if (error) return errResult(error);
        }
      }
    }

    revalidatePath("/team");
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}

export async function toggleUserActiveAction(
  userId: string,
  isActive: boolean,
): Promise<ActionResult> {
  try {
    await requirePermission("users.deactivate");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("profiles")
      .update({ is_active: isActive })
      .eq("id", userId);
    if (error) return errResult(error);

    try {
      if (hasLocalServiceRole()) {
        const admin = createSupabaseAdminClient();
        await admin.auth.admin.updateUserById(userId, {
          ban_duration: isActive ? "none" : "876000h",
        });
      } else {
        await supabase.functions.invoke("admin-users", {
          body: { action: "toggle_ban", user_id: userId, is_active: isActive },
        });
      }
    } catch {
      // RLS immediately blocks deactivated accounts
    }

    revalidatePath("/team");
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}

export async function sendEmployeePasswordResetAction(
  userId: string,
  mode: "email" | "link" = "email",
): Promise<ActionResult<{ resetLink?: string }>> {
  try {
    await requirePermission("users.update");
    const supabase = await createSupabaseServerClient();
    const { data: target } = await supabase
      .from("profiles")
      .select("id, email")
      .eq("id", userId)
      .maybeSingle();

    if (!target?.email) return errResult("المستخدم غير موجود");
    const env = getPublicEnv();
    const redirectTo = `${env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/auth/reset-password`;

    if (mode === "link") {
      await requireSuperAdmin();
      if (hasLocalServiceRole()) {
        const admin = createSupabaseAdminClient();
        const { data, error } = await admin.auth.admin.generateLink({
          type: "recovery",
          email: target.email,
          options: { redirectTo },
        });
        if (error) return errResult(error);
        return okResult({ resetLink: data?.properties?.action_link });
      } else {
        const { data, error } = await supabase.functions.invoke("admin-users", {
          body: {
            action: "generate_recovery_link",
            email: target.email,
            redirect_to: redirectTo,
          },
        });
        if (error || !data?.resetLink) {
          return errResult(data?.error || error?.message || "تعذر توليد الرابط");
        }
        return okResult({ resetLink: data.resetLink as string });
      }
    }

    const { error } = await supabase.auth.resetPasswordForEmail(target.email, {
      redirectTo,
    });
    if (error) return errResult(error);
    return okResult({});
  } catch (e) {
    return errResult(e);
  }
}

export async function toggleRolePermissionAction(
  roleId: string,
  permissionId: string,
  enabled: boolean,
): Promise<ActionResult> {
  try {
    await requireSuperAdmin();
    const supabase = await createSupabaseServerClient();
    if (enabled) {
      const { error } = await supabase
        .from("role_permissions")
        .insert({ role_id: roleId, permission_id: permissionId });
      if (error) return errResult(error);
    } else {
      const { error } = await supabase
        .from("role_permissions")
        .delete()
        .eq("role_id", roleId)
        .eq("permission_id", permissionId);
      if (error) return errResult(error);
    }
    revalidatePath("/settings");
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}

export async function updateNotificationSettingsAction(
  settings: Record<string, boolean>,
): Promise<ActionResult> {
  try {
    const actor = await requirePermission("settings.manage");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("app_settings")
      .update({ value: settings, updated_by: actor.userId })
      .eq("key", "notifications");
    if (error) return errResult(error);
    revalidatePath("/settings");
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}

export async function markNotificationsReadAction(
  ids?: string[],
): Promise<ActionResult> {
  try {
    await requireSession();
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("mark_notifications_read", {
      p_ids: ids && ids.length > 0 ? ids : null,
    });
    if (error) return errResult(error);
    revalidatePath("/notifications");
    revalidatePath("/", "layout");
    return okResult();
  } catch (e) {
    return errResult(e);
  }
}
