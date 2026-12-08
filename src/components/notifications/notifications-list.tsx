"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, EmptyState } from "@/components/ui/card";
import { markNotificationsReadAction } from "@/lib/actions/users";
import { formatCairoDateTime } from "@/lib/utils";
import type { NotificationItem } from "@/lib/types";

export function NotificationsList({ items }: { items: NotificationItem[] }) {
  const router = useRouter();
  const unreadIds = items.filter((n) => !n.read_at).map((n) => n.id);

  async function markAll() {
    const res = await markNotificationsReadAction();
    if (!res.ok) {
      toast.error(res.error ?? "تعذر التحديث");
      return;
    }
    toast.success("تم تحديد جميع الإشعارات كمقروءة");
    router.refresh();
  }

  async function markOne(id: string) {
    await markNotificationsReadAction([id]);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#151515]">مركز الإشعارات</h1>
          <p className="mt-1 text-xs text-[#575B58]">
            تنبيهات المهام الجديدة، تغييرات المواعيد، نتائج المراجعة، وتحديثات الحضور والمشاريع.
          </p>
        </div>

        {unreadIds.length > 0 && (
          <Button variant="outline" size="sm" onClick={markAll}>
            <CheckCheck className="h-4 w-4" />
            <span>تحديد الكل كمقروء ({unreadIds.length})</span>
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-5 w-5" />}
          title="لا توجد إشعارات حتى الآن"
          description="ستصل إليك هنا جميع التنبيهات الفورية المتعلقة بعملك."
        />
      ) : (
        <Card>
          <CardContent className="divide-y divide-[#EFECE2] p-0">
            {items.map((n) => (
              <div
                key={n.id}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 ${
                  !n.read_at ? "bg-[#FAF8F3]" : "bg-white"
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    {!n.read_at && <Badge tone="gold">جديد</Badge>}
                    {n.link ? (
                      <Link
                        href={n.link}
                        onClick={() => !n.read_at && markOne(n.id)}
                        className="text-sm font-bold text-[#151515] hover:text-[#0F3E2E]"
                      >
                        {n.title}
                      </Link>
                    ) : (
                      <span className="text-sm font-bold text-[#151515]">
                        {n.title}
                      </span>
                    )}
                  </div>
                  {n.body && (
                    <p className="text-xs text-[#575B58]">{n.body}</p>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-[11px] text-[#575B58]">
                    {formatCairoDateTime(n.created_at)}
                  </span>
                  {!n.read_at && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => markOne(n.id)}
                    >
                      تمت القراءة
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
