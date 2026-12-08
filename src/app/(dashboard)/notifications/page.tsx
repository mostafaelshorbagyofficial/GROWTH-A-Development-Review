import { requireSession } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NotificationsList } from "@/components/notifications/notifications-list";
import type { NotificationItem } from "@/lib/types";

export default async function NotificationsPage() {
  const ctx = await requireSession();
  const supabase = await createSupabaseServerClient();

  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", ctx.userId)
    .order("created_at", { ascending: false })
    .limit(80);

  return <NotificationsList items={(data ?? []) as NotificationItem[]} />;
}
