"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  MapPinCheck,
  Building2,
  FolderKanban,
  CheckSquare,
  FileSpreadsheet,
  Users,
  Bell,
  Settings,
  UserCircle,
  LogOut,
  Menu,
  X,
  ShieldCheck,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import { ROLE_LABELS } from "@/lib/constants";
import { signOutAction } from "@/lib/actions/auth";
import type { ExperienceTier, Profile } from "@/lib/types";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export function AppShell({
  profile,
  roles,
  tier,
  unreadCount,
  children,
}: {
  profile: Profile;
  roles: string[];
  tier: ExperienceTier;
  unreadCount: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const navItems: NavItem[] = [
    { href: "/", label: "الرئيسية", icon: LayoutDashboard },
    { href: "/attendance", label: "الحضور والانصراف", icon: MapPinCheck },
    { href: "/clients", label: "العملاء", icon: Building2 },
    { href: "/projects", label: "المشاريع", icon: FolderKanban },
    { href: "/tasks", label: "المهام", icon: CheckSquare },
    { href: "/reports", label: "التقارير اليومية", icon: FileSpreadsheet },
    { href: "/team", label: "فريق العمل", icon: Users },
    {
      href: "/notifications",
      label: "الإشعارات",
      icon: Bell,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
    { href: "/settings", label: "الإعدادات", icon: Settings },
  ];

  const primaryRoleLabel =
    roles.length > 0
      ? ROLE_LABELS[roles[0]] ?? roles[0]
      : profile.job_title || "عضو الفريق";

  const tierLabel: Record<ExperienceTier, string> = {
    super_admin: "واجهة المدير العام",
    management: "واجهة الإدارة",
    project_manager: "واجهة مدير المشروع",
    employee: "بوابة الموظف",
  };

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <div className="min-h-screen bg-[#F8F6F0] text-[#151515] flex">
      {/* Desktop RTL Sidebar (Right side) */}
      <aside className="hidden lg:flex lg:w-68 lg:shrink-0 lg:flex-col bg-[#0F3E2E] text-[#F8F6F0] border-l border-[#16533e]">
        <div className="px-6 py-5 border-b border-white/10">
          <Link href="/" className="block">
            <BrandLogo variant="compact" theme="dark" className="h-8" />
          </Link>
          <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-[#D4AF57]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{tierLabel[tier]}</span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-[#D4AF57] text-[#151515] font-bold shadow-xs"
                    : "text-[#F8F6F0]/85 hover:bg-white/10 hover:text-[#F8F6F0]",
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-bold",
                      active
                        ? "bg-[#0F3E2E] text-[#F8F6F0]"
                        : "bg-[#D4AF57] text-[#151515]",
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4 space-y-2">
          <Link
            href="/profile"
            className="flex items-center gap-3 rounded-lg px-2.5 py-2 hover:bg-white/10 transition-colors"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#D4AF57]/20 text-[#D4AF57] font-bold text-sm">
              {(profile.full_name || profile.email || "G").trim().charAt(0)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-[#F8F6F0]">
                {profile.full_name || profile.email}
              </p>
              <p className="truncate text-[11px] text-[#F8F6F0]/70">
                {primaryRoleLabel}
              </p>
            </div>
            <UserCircle className="h-4 w-4 text-[#D4AF57]" />
          </Link>
          <form action={signOutAction}>
            <button
              type="submit"
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#F8F6F0]/80 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>تسجيل الخروج</span>
            </button>
          </form>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#151515]/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="h-full w-72 bg-[#0F3E2E] text-[#F8F6F0] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <BrandLogo variant="compact" theme="dark" className="h-7" />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10"
                aria-label="إغلاق القائمة"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium",
                      active
                        ? "bg-[#D4AF57] text-[#151515] font-bold"
                        : "text-[#F8F6F0]/85 hover:bg-white/10",
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span className="rounded-full bg-[#D4AF57] px-2 py-0.5 text-[11px] font-bold text-[#151515]">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
            <div className="border-t border-white/10 p-4 space-y-2">
              <Link
                href="/profile"
                onClick={() => setMobileOpen(false)}
                className="block rounded-lg px-3 py-2 text-xs font-semibold hover:bg-white/10"
              >
                الملف الشخصي — {profile.full_name || profile.email}
              </Link>
              <form action={signOutAction}>
                <button
                  type="submit"
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-[#F8F6F0]/80 hover:bg-white/10"
                >
                  <LogOut className="h-4 w-4" />
                  <span>تسجيل الخروج</span>
                </button>
              </form>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-15 items-center justify-between border-b border-[#E2DDD0] bg-white/95 px-4 backdrop-blur-xs lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-[#0F3E2E] hover:bg-[#F1EEE5] lg:hidden"
              aria-label="فتح القائمة"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <BrandLogo variant="compact" theme="light" className="h-6" />
            </div>
            <p className="hidden lg:block text-xs font-medium text-[#575B58]">
              GROWTH A — نظام إدارة الأعمال والعمليات الداخلية (توقيت القاهرة)
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/notifications"
              className="relative rounded-lg p-2 text-[#151515] hover:bg-[#F1EEE5]"
              aria-label="الإشعارات"
            >
              <Bell className="h-5 w-5 text-[#0F3E2E]" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -left-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#D4AF57] px-1 text-[10px] font-bold text-[#151515]">
                  {unreadCount}
                </span>
              )}
            </Link>
            <Link
              href="/profile"
              className="hidden sm:flex items-center gap-2 rounded-lg border border-[#E2DDD0] bg-[#FAF8F3] px-3 py-1.5 text-xs font-semibold text-[#151515] hover:bg-[#F1EEE5]"
            >
              <span>{profile.full_name || profile.email}</span>
              <span className="text-[#0F3E2E]">• {primaryRoleLabel}</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
