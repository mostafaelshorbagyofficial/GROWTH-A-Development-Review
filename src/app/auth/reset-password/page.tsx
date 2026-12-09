"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, ShieldCheck, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { updatePasswordAction } from "@/lib/actions/auth";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isFirstLogin = searchParams.get("first_login") === "1";

  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [loading, setLoading] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      toast.error("كلمة المرور يجب ألا تقل عن 8 أحرف");
      return;
    }
    if (password !== confirm) {
      toast.error("كلمتا المرور غير متطابقتين");
      return;
    }

    setLoading(true);
    try {
      const res = await updatePasswordAction(password);
      if (!res.ok) {
        toast.error(res.error ?? "تعذر تحديث كلمة المرور");
        return;
      }
      toast.success("تم تعيين كلمة المرور بنجاح");
      router.push("/");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardContent className="p-7">
        <div className="flex flex-col items-center text-center mb-6">
          <BrandLogo variant="compact" className="h-9" />
          <div className="mt-4 flex items-center gap-1.5 text-[#0F3E2E]">
            <ShieldCheck className="h-5 w-5" />
            <h1 className="text-base font-bold">
              {isFirstLogin ? "تغيير كلمة المرور المؤقتة" : "إعداد كلمة المرور"}
            </h1>
          </div>
          <p className="mt-1 text-xs text-[#575B58]">
            {isFirstLogin
              ? "لأمان حسابك في منصة GROWTH A، يجب تعيين كلمة مرور شخصية جديدة قبل المتابعة."
              : "اختر كلمة مرور قوية لحسابك في منصة GROWTH A"}
          </p>
        </div>

        {isFirstLogin && (
          <div className="mb-4 flex items-start gap-2 rounded-xl border border-[#D4AF57] bg-[#F7EFD9]/70 p-3 text-xs text-[#151515]">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#7A5E18] mt-0.5" />
            <span>
              هذا تسجيل الدخول الأول بحسابك المؤقت. اختر كلمة مرور قوية خاصة بك (8 أحرف على الأقل) ولن يُطلب منك تغييرها مجدداً.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="new-pw">كلمة المرور الجديدة (8 أحرف على الأقل)</Label>
            <Input
              id="new-pw"
              type="password"
              dir="ltr"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="text-left"
            />
          </div>
          <div>
            <Label htmlFor="confirm-pw">تأكيد كلمة المرور</Label>
            <Input
              id="confirm-pw"
              type="password"
              dir="ltr"
              required
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="text-left"
            />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>حفظ كلمة المرور والدخول</span>
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8F6F0] px-4 py-10">
      <React.Suspense fallback={<div className="text-sm text-[#575B58]">جارٍ التحميل...</div>}>
        <ResetPasswordForm />
      </React.Suspense>
    </div>
  );
}
