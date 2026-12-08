import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ClientsView } from "@/components/clients/clients-view";
import type { Client } from "@/lib/types";

export default async function ClientsPage() {
  const ctx = await requireSession();
  const supabase = await createSupabaseServerClient();

  const [{ data: clients }, { data: projects }] = await Promise.all([
    supabase.from("clients").select("*").order("created_at", { ascending: false }),
    supabase.from("projects").select("id, client_id"),
  ]);

  const counts: Record<string, number> = {};
  for (const p of projects ?? []) {
    if (p.client_id) {
      counts[p.client_id] = (counts[p.client_id] ?? 0) + 1;
    }
  }

  const canManage =
    ctx.roles.includes("super_admin") || ctx.permissions.has("clients.manage");

  return (
    <ClientsView
      clients={(clients ?? []) as Client[]}
      projectCountByClient={counts}
      canManage={canManage}
    />
  );
}
