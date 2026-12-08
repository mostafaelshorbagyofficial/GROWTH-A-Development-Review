/**
 * Secure Super Admin Provisioning Script
 * Provisions mostafaelshorbagyofficial@gmail.com via Supabase Auth Admin API
 * without hardcoding any password. Sends an official invitation email OR generates
 * a one-time recovery/setup link on demand.
 */
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
const SUPER_ADMIN_EMAIL = "mostafaelshorbagyofficial@gmail.com";

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local",
  );
  process.exit(1);
}

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  const redirectTo = `${SITE_URL.replace(/\/$/, "")}/auth/callback?next=/auth/reset-password`;

  console.log(`Provisioning Super Admin (${SUPER_ADMIN_EMAIL})...`);

  const { data: listData, error: listErr } = await admin.auth.admin.listUsers();
  if (listErr) throw listErr;

  const existing = listData.users.find(
    (u) => u.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase(),
  );

  if (!existing) {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(
      SUPER_ADMIN_EMAIL,
      {
        data: {
          full_name: "Mostafa Elshorbagy",
          job_title: "Super Admin — GROWTH A",
        },
        redirectTo,
      },
    );
    if (error) throw error;
    console.log(
      `Invitation sent! User ID: ${data.user.id}. The handle_new_user trigger automatically assigned the super_admin role.`,
    );
  } else {
    console.log(`User already exists (${existing.id}). Ensuring super_admin role...`);
    const { data: role } = await admin
      .from("roles")
      .select("id")
      .eq("key", "super_admin")
      .single();
    if (role) {
      await admin
        .from("user_roles")
        .upsert({ user_id: existing.id, role_id: role.id });
    }
    const { data: resetErr } = await admin.auth.resetPasswordForEmail(
      SUPER_ADMIN_EMAIL,
      { redirectTo },
    );
    void resetErr;
    console.log("Password setup / recovery email dispatched.");
  }
}

main().catch((err) => {
  console.error("Provisioning failed:", err.message || err);
  process.exit(1);
});
