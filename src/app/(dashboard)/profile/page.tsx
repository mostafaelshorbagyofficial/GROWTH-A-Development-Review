import { requireSession } from "@/lib/auth";
import { ProfileEditor } from "@/components/profile/profile-editor";

export default async function ProfilePage() {
  const ctx = await requireSession();
  return <ProfileEditor profile={ctx.profile} roles={ctx.roles} />;
}
