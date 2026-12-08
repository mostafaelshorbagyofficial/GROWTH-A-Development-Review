import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";
import { BrandLogo } from "@/components/brand/logo";
import { Card, CardContent } from "@/components/ui/card";

export default function SetupStatusPage() {
  if (isSupabaseConfigured()) {
    redirect("/login");
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8F6F0] px-4 py-12">
      <Card className="max-w-xl w-full">
        <CardContent className="p-8 space-y-5">
          <div className="flex flex-col items-center text-center">
            <BrandLogo variant="full" className="h-20" />
            <h1 className="mt-5 text-lg font-bold text-[#151515]">
              ربط مشروع Supabase مطلوب لإكمال التشغيل
            </h1>
            <p className="mt-1 text-xs text-[#575B58]">
              تطبيق GROWTH A يعتمد حصرياً على Supabase كقاعدة بيانات ومصادقة حقيقية بدون أي بيانات وهمية.
            </p>
          </div>
          <div className="rounded-xl border border-[#E2DDD0] bg-[#FAF8F3] p-4 text-xs space-y-2 text-[#151515]">
            <p className="font-bold text-[#0F3E2E]">متغيرات البيئة المطلوبة في `.env.local`:</p>
            <pre dir="ltr" className="overflow-x-auto rounded-lg bg-[#151515] p-3 text-[11px] text-[#F8F6F0]">
{`NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
NEXT_PUBLIC_SITE_URL=http://localhost:3000`}
            </pre>
            <p className="text-[#575B58]">
              بعد إضافة المتغيرات وتنفيذ ملفات الترحيل في `supabase/migrations`، أعد تشغيل الخادم وسيتم توجيهك تلقائياً لشاشة تسجيل الدخول.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
