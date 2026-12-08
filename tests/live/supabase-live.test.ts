/**
 * Live Supabase E2E Verification Suite
 * Runs against a connected Supabase project using isolated temporary test
 * accounts (never touches or mutates the real Super Admin account).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const configured = Boolean(
  url &&
    anonKey &&
    serviceKey &&
    url.startsWith("http") &&
    !url.includes("YOUR-PROJECT-REF"),
);

describe.skipIf(!configured)("live supabase production verification", () => {
  let admin: SupabaseClient;
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  });

  afterAll(async () => {
    for (const id of createdUserIds) {
      await admin.auth.admin.deleteUser(id);
    }
  });

  it("rejects unauthenticated reads on profiles & tasks", async () => {
    const anon = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await anon.from("profiles").select("*");
    expect(error || (data ?? []).length === 0).toBeTruthy();
  });

  it("runs isolated role-scoped workflow with temporary test accounts", async () => {
    const stamp = Date.now();
    const pmEmail = `qa.pm.${stamp}@growtha-test.local`;
    const empEmail = `qa.emp.${stamp}@growtha-test.local`;
    const pw = `Qa!${stamp}Secure#9`;

    const { data: pmAuth, error: e1 } = await admin.auth.admin.createUser({
      email: pmEmail,
      password: pw,
      email_confirm: true,
      user_metadata: { full_name: "QA Project Manager" },
    });
    expect(e1).toBeNull();
    createdUserIds.push(pmAuth.user!.id);

    const { data: empAuth, error: e2 } = await admin.auth.admin.createUser({
      email: empEmail,
      password: pw,
      email_confirm: true,
      user_metadata: { full_name: "QA Designer" },
    });
    expect(e2).toBeNull();
    createdUserIds.push(empAuth.user!.id);

    const { data: roles } = await admin
      .from("roles")
      .select("id, key")
      .in("key", ["project_manager", "designer"]);
    const pmRole = roles!.find((r) => r.key === "project_manager")!.id;
    const desRole = roles!.find((r) => r.key === "designer")!.id;

    await admin
      .from("user_roles")
      .insert([
        { user_id: pmAuth.user!.id, role_id: pmRole },
        { user_id: empAuth.user!.id, role_id: desRole },
      ]);

    const pmClient = createClient(url, anonKey);
    await pmClient.auth.signInWithPassword({ email: pmEmail, password: pw });

    const empClient = createClient(url, anonKey);
    await empClient.auth.signInWithPassword({ email: empEmail, password: pw });

    // Employee checks in with geolocation
    const { data: att, error: attErr } = await empClient.rpc(
      "attendance_check_in",
      {
        p_lat: 30.0444,
        p_lng: 31.2357,
        p_accuracy: 10,
        p_location_status: "verified",
      },
    );
    expect(attErr).toBeNull();
    expect(att.check_in_location_status).toBe("verified");

    // PM creates project, adds employee, creates task, assigns it
    const { data: proj, error: pErr } = await pmClient
      .from("projects")
      .insert({
        name: `QA Project ${stamp}`,
        manager_id: pmAuth.user!.id,
        created_by: pmAuth.user!.id,
        status: "active",
      })
      .select("id")
      .single();
    expect(pErr).toBeNull();

    await pmClient.from("project_members").insert({
      project_id: proj!.id,
      user_id: empAuth.user!.id,
      added_by: pmAuth.user!.id,
    });

    const { data: task, error: tErr } = await pmClient
      .from("tasks")
      .insert({
        title: "QA Deliverable",
        project_id: proj!.id,
        created_by: pmAuth.user!.id,
      })
      .select("id")
      .single();
    expect(tErr).toBeNull();

    await pmClient.from("task_assignees").insert({
      task_id: task!.id,
      user_id: empAuth.user!.id,
      assigned_by: pmAuth.user!.id,
    });

    // Employee submits deliverable -> PM approves
    const { data: subId, error: sErr } = await empClient.rpc("submit_task", {
      p_task: task!.id,
      p_work_completed: "Completed design deliverable",
      p_links: ["https://example.com/deliverable"],
    });
    expect(sErr).toBeNull();

    const { error: revErr } = await pmClient.rpc("review_task_submission", {
      p_submission: subId,
      p_decision: "approved",
      p_comment: "Approved by QA PM",
    });
    expect(revErr).toBeNull();

    // Cleanup project
    await admin.from("projects").delete().eq("id", proj!.id);
  });
});
