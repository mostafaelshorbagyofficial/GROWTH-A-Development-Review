import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "./supabase/server";
import type { ExperienceTier, PermissionKey, Profile, SessionContext } from "./types";

export function computeExperienceTier(roles: string[], permissions: Set<string>): ExperienceTier {
  if (roles.includes("super_admin")) return "super_admin";
  if (
    roles.includes("management") ||
    permissions.has("attendance.view") ||
    permissions.has("projects.view")
  ) {
    return "management";
  }
  if (roles.includes("project_manager") || permissions.has("tasks.assign")) {
    return "project_manager";
  }
  return "employee";
}

export const getSessionContext = cache(async (): Promise<SessionContext | null> => {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return null;

  const [profileRes, rolesRes, permsRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.rpc("my_role_keys"),
    supabase.rpc("my_permissions"),
  ]);

  const profile = profileRes.data as Profile | null;
  if (!profile || !profile.is_active) {
    return null;
  }

  const roles = Array.isArray(rolesRes.data) ? (rolesRes.data as string[]) : [];
  const permArr = Array.isArray(permsRes.data) ? (permsRes.data as string[]) : [];
  const permissions = new Set<string>(permArr);
  const tier = computeExperienceTier(roles, permissions);

  return {
    userId: user.id,
    profile,
    roles,
    permissions,
    tier,
  };
});

export async function requireSession(): Promise<SessionContext> {
  const ctx = await getSessionContext();
  if (!ctx) {
    redirect("/login");
  }
  return ctx;
}

export async function requirePermission(perm: PermissionKey): Promise<SessionContext> {
  const ctx = await requireSession();
  if (!ctx.permissions.has(perm) && !ctx.roles.includes("super_admin")) {
    throw new Error("لا تملك الصلاحية اللازمة لتنفيذ هذا الإجراء.");
  }
  return ctx;
}

export async function requireSuperAdmin(): Promise<SessionContext> {
  const ctx = await requireSession();
  if (!ctx.roles.includes("super_admin")) {
    throw new Error("هذا الإجراء مخصص للمدير العام للنظام فقط.");
  }
  return ctx;
}
