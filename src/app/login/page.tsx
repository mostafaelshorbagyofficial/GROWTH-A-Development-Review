"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Lock, Mail } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { requestPasswordResetAction, signInAction } from "@/lib/actions/auth";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") || "/";
  const [mode, setMode] = React.useState<"login" | "forgot">("login");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [loading, setLoading] = React.useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await signInAction({ email, password });
      if (!res.ok) {
        toast.error(res.error ?? "تعذر تسجيل الدخول");
        return;
      }
      toast.success("مرحباً بك في نظام GROWTH A");
      router.push(next.startsWith("/") ? next : "/");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await requestPasswordResetAction(email);
      if (!res.ok) {
        toast.error(res.error ?? "تعذر إرسال الرابط");
        return;
      }
      toast.success("تم إرسال رابط استعادة كلمة المرور إلى بريدك الإلكتروني");
      setMode("login");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md border-[#E2DDD0] bg-white shadow-sm">
      <CardContent className="p-7 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <BrandLogo variant="full" theme="light" className="h-20" />
          <div className="mt-4 h-px w-20 bg-[#D4AF57]" />
          <h1 className="mt-4 text-lg font-bold text-[#151515]">
            {mode === "login" ? "تسجيل الدخول إلى المنصة" : "استعادة كلمة المرور"}
          </h1>
          <p className="mt-1 text-xs text-[#575B58]">
            {mode === "login"
              ? "منصة الإدارة الداخلية لوكالة GROWTH A"
              : "أدخل بريدك الإلكتروني لإرسال رابط إعداد كلمة مرور جديدة"}
          </p>
        </div>

        {mode === "login" ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <Label htmlFor="email">البريد الإلكتروني</Label>
              <div className="relative">
                <Input
                  id="email"
                  type="email"
                  dir="ltr"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@growtha.agency"
                  className="pl-9 text-left"
                />
                <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#8A8D8A]" />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <Label htmlFor="password" className="mb-0">
                  كلمة المرور
                </Label>
                <button
                  type="button"
                  onClick={() => setMode("forgot")}
                  className="text-xs font-semibold text-[#0F3E2E] hover:underline cursor-pointer"
                >
                  نسيت كلمة المرور؟
                </button>
              </div>
              <div className="relative">
                <Input
                  id="password"
                  type="password"
                  dir="ltr"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pl-9 text-left"
                />
                <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#8A8D8A]" />
              </div>
            </div>

            <Button type="submit" className="w-full" size="lg" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>تسجيل الدخول</span>
            </Button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <Label htmlFor="reset-email">البريد الإلكتروني المسجل</Label>
              <Input
                id="reset-email"
                type="email"
                dir="ltr"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@growtha.agency"
                className="text-left"
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>إرسال رابط الاستعادة</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => setMode("login")}
            >
              العودة لتسجيل الدخول
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8F6F0] px-4 py-10">
      <div className="fixed top-0 inset-x-0 h-1.5 bg-[#0F3E2E]" />
      <React.Suspense fallback={<div className="text-sm text-[#575B58]">جارٍ التحميل...</div>}>
        <LoginForm />
      </React.Suspense>
      <p className="mt-6 text-xs text-[#575B58]">
        © {new Date().getFullYear()} GROWTH A — Business Development &amp; Marketing Agency
      </p>
    </div>
  );
}
