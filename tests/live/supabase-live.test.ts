import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const configured = Boolean(
  url && anonKey && url.startsWith("http") && !url.includes("YOUR-PROJECT-REF"),
);

describe.skipIf(!configured)("live cloud supabase security verification", () => {
  it("denies unauthenticated anon access to all sensitive tables", async () => {
    const anon = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    for (const table of [
      "profiles",
      "tasks",
      "attendance",
      "daily_reports",
      "clients",
      "projects",
      "activity_logs",
      "notifications",
    ]) {
      const { error } = await anon.from(table).select("*").limit(1);
      expect(error).not.toBeNull();
    }
  });

  it("denies unauthenticated anon execution of workflow RPCs", async () => {
    const anon = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error } = await anon.rpc("attendance_check_in", {
      p_lat: 30.0444,
      p_lng: 31.2357,
      p_accuracy: 10,
    });
    expect(error).not.toBeNull();
  });

  it("protects admin-users Edge Function with JWT verification", async () => {
    const res = await fetch(`${url}/functions/v1/admin-users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_user" }),
    });
    expect(res.status).toBe(401);
  });

  it("locks bootstrap-owner Edge Function after initial Super Admin provisioning", async () => {
    const res = await fetch(`${url}/functions/v1/bootstrap-owner`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect([401, 409, 410]).toContain(res.status);
  });
});
