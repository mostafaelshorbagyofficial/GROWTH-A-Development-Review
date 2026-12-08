"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Card className="max-w-lg mx-auto mt-10">
      <CardContent className="p-6 text-center space-y-3">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#FBEAEA] text-[#9E2A2B]">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h2 className="text-base font-bold text-[#151515]">
          حدث خطأ أثناء تحميل البيانات
        </h2>
        <p className="text-xs text-[#575B58]">
          {error.message || "يرجى المحاولة مرة أخرى."}
        </p>
        <Button onClick={reset} size="sm">
          إعادة المحاولة
        </Button>
      </CardContent>
    </Card>
  );
}
