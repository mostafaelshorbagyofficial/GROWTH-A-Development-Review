"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, KeyRound, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { FileUploadButton } from "@/components/files/file-upload";
import { updateMyProfileAction, updatePasswordAction } from "@/lib/actions/auth";
import { ROLE_LABELS } from "@/lib/constants";
import type { Profile } from "@/lib/types";

export function ProfileEditor({
  profile,
  roles,
}: {
  profile: Profile;
  roles: string[];
}) {
  const router = useRouter();
  const [fullName, setFullName] = React.useState(profile.full_name);
  const [phone, setPhone] = React.useState(profile.phone ?? "");
  const [avatarPath, setAvatarPath] = React.useState<string | null>(
    profile.avatar_path,
  );
  const [newPassword, setNewPassword] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [pwSaving, setPwSaving] = React.useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await updateMyProfileAction({
        full_name: fullName,
        phone,
        avatar_path: avatarPath,
      });
      if (!res.ok) {
        toast.error(res.error ?? "تعذر التحديث");
        return;
      }
      toast.success("تم حفظ بيانات ملفك الشخصي");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePw(e: React.FormEvent) {
    e.preventDefault();
    setPwSaving(true);
    try {
      const res = await updatePasswordAction(newPassword);
      if (!res.ok) {
        toast.error(res.error ?? "تعذر تغيير كلمة المرور");
        return;
      }
      toast.success("تم تغيير كلمة المرور بنجاح");
      setNewPassword("");
    } finally {
      setPwSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-bold text-[#151515]">الملف الشخصي</h1>
        <p className="mt-1 text-xs text-[#575B58]">
          بيانات حسابك في منصة GROWTH A وإعدادات الأمان الخاصة بك.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>المعلومات الأساسية</CardTitle>
          <div className="flex flex-wrap gap-1.5">
            {roles.map((r) => (
              <Badge key={r} tone={r === "super_admin" ? "gold" : "green"}>
                {ROLE_LABELS[r] ?? r}
              </Badge>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label>الاسم الكامل</Label>
                <Input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div>
                <Label>البريد الإلكتروني الرسمي</Label>
                <Input value={profile.email} disabled dir="ltr" />
              </div>
              <div>
                <Label>المسمى الوظيفي (يُعدّل بواسطة الإدارة)</Label>
                <Input value={profile.job_title || "—"} disabled />
              </div>
              <div>
                <Label>رقم الهاتف</Label>
                <Input
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>الصورة الشخصية (تُحفظ في خزنة profile-images الخاصة)</Label>
              <FileUploadButton
                bucket="profile-images"
                pathPrefix={profile.id}
                label="تحديث الصورة الشخصية"
                onUploaded={async (meta) => {
                  setAvatarPath(meta.storage_path);
                  await updateMyProfileAction({
                    full_name: fullName,
                    phone,
                    avatar_path: meta.storage_path,
                  });
                  router.refresh();
                }}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>حفظ التعديلات</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#0F3E2E]" />
            <CardTitle>تغيير كلمة المرور</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePw} className="flex flex-col sm:flex-row gap-3">
            <Input
              type="password"
              dir="ltr"
              minLength={8}
              required
              placeholder="كلمة المرور الجديدة (8 أحرف على الأقل)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="flex-1 text-left"
            />
            <Button type="submit" variant="outline" disabled={pwSaving}>
              {pwSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>تحديث كلمة المرور</span>
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
