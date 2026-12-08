import "server-only";
import { z } from "zod";
import { getPublicEnv } from "./env";

const serviceSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z
    .string()
    .min(20, "SUPABASE_SERVICE_ROLE_KEY مطلوب لعمليات إدارة الحسابات"),
});

export function getServiceRoleKey(): string {
  const parsed = serviceSchema.safeParse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });
  if (!parsed.success) {
    throw new Error(
      "مفتاح SUPABASE_SERVICE_ROLE_KEY غير مُعد على الخادم. أضفه في متغيرات البيئة المحمية.",
    );
  }
  return parsed.data.SUPABASE_SERVICE_ROLE_KEY;
}

export function getServerEnv() {
  return {
    ...getPublicEnv(),
    SUPABASE_SERVICE_ROLE_KEY: getServiceRoleKey(),
  };
}
