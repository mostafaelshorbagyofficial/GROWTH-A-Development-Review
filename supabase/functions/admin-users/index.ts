import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

Deno.serve(async (req: Request) => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "غير مصرح" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: { user }, error: userErr } = await callerClient.auth.getUser();
  if (userErr || !user) {
    return new Response(JSON.stringify({ error: "جلسة غير صالحة" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { data: perms } = await callerClient.rpc("my_permissions");
  const { data: roles } = await callerClient.rpc("my_role_keys");
  const permSet = new Set<string>(Array.isArray(perms) ? perms : []);
  const isSuper = Array.isArray(roles) && roles.includes("super_admin");

  const body = await req.json();
  const action = body?.action as string;

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  if (action === "create_user") {
    if (!isSuper && !permSet.has("users.create")) {
      return new Response(JSON.stringify({ error: "لا تملك صلاحية إنشاء مستخدمين" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }
    const email = String(body.email || "").trim().toLowerCase();
    const fullName = String(body.full_name || "").trim();
    const jobTitle = body.job_title ? String(body.job_title).trim() : null;
    const phone = body.phone ? String(body.phone).trim() : null;
    const mode = body.mode === "setup_link" ? "setup_link" : "invite";
    const redirectTo = String(body.redirect_to || "");

    if (mode === "invite") {
      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
        data: { full_name: fullName, job_title: jobTitle, phone },
        redirectTo,
      });
      if (error || !data.user) {
        return new Response(JSON.stringify({ error: error?.message || "تعذر إرسال الدعوة" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ userId: data.user.id }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    } else {
      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: { full_name: fullName, job_title: jobTitle, phone },
      });
      if (createErr || !created.user) {
        return new Response(JSON.stringify({ error: createErr?.message || "تعذر إنشاء الحساب" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
        type: "recovery",
        email,
        options: { redirectTo },
      });
      if (linkErr) {
        return new Response(JSON.stringify({ error: linkErr.message }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({
          userId: created.user.id,
          setupLink: linkData?.properties?.action_link,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
  }

  if (action === "toggle_ban") {
    if (!isSuper && !permSet.has("users.deactivate")) {
      return new Response(JSON.stringify({ error: "غير مصرح" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }
    const targetId = String(body.user_id || "");
    const isActive = Boolean(body.is_active);
    const { error } = await admin.auth.admin.updateUserById(targetId, {
      ban_duration: isActive ? "none" : "876000h",
    });
    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (action === "generate_recovery_link") {
    if (!isSuper) {
      return new Response(JSON.stringify({ error: "للمدير العام فقط" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }
    const email = String(body.email || "").trim().toLowerCase();
    const redirectTo = String(body.redirect_to || "");
    const { data, error } = await admin.auth.admin.generateLink({
      type: "recovery",
      email,
      options: { redirectTo },
    });
    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(
      JSON.stringify({ resetLink: data?.properties?.action_link }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }

  return new Response(JSON.stringify({ error: "Unknown action" }), {
    status: 400,
    headers: { "Content-Type": "application/json" },
  });
});
