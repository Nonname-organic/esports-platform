"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Shield, LogIn, ChevronsLeft, ChevronsRight } from "lucide-react";
import { useAuthStore } from "@/store/auth-store";
import { ACCOUNT_NAV, ORGANIZER_NAV, PUBLIC_NAV } from "@/components/nav-items";
import { useMyStaffAssignments } from "@/features/tournament-staff/api/staff-api";
import { cn } from "@/lib/utils";
import s from "@/components/chrome.module.css";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { isAuthenticated, user, _hasHydrated } = useAuthStore();
  const [collapsed, setCollapsed] = useState(false);
  const canOrganize = isAuthenticated && (user?.role === "organizer" || user?.role === "admin");
  const { data: staffAssignments } = useMyStaffAssignments(_hasHydrated && isAuthenticated && !!user && !canOrganize);

  useEffect(() => {
    try { setCollapsed(localStorage.getItem("sidebar-collapsed") === "1"); } catch { /* ignore */ }
  }, []);

  const toggle = () => setCollapsed((c) => {
    const next = !c;
    try { localStorage.setItem("sidebar-collapsed", next ? "1" : "0"); } catch { /* ignore */ }
    return next;
  });

  if (!_hasHydrated) {
    return (
      <div className="flex h-[calc(100vh-var(--hh))] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
      </div>
    );
  }

  const authed = isAuthenticated && !!user;
  const isOrganizer = authed && (user!.role === "organizer" || user!.role === "admin");
  const isStaff = authed && !isOrganizer && (staffAssignments?.length ?? 0) > 0;
  const isAdmin = authed && user!.role === "admin";

  const renderLink = ({ href, label, icon: Icon }: { href: string; label: string; icon: React.ElementType }) => (
    <Link
      key={href}
      href={href}
      title={collapsed ? label : undefined}
      aria-current={pathname === href ? "page" : undefined}
    >
      <Icon />
      {!collapsed && <span>{label}</span>}
    </Link>
  );

  const section = (title: string, links: React.ReactNode) => (
    <div className={s.sbSec}>
      {!collapsed && <p>{title}</p>}
      <nav className={s.sbNav}>{links}</nav>
    </div>
  );

  return (
    <div className="flex min-h-[calc(100vh-var(--hh))]">
      {/* 左のメニューは lg 以上。狭い幅ではヘッダーのメニューから同じ行き先を開く */}
      <aside className={cn(s.sb, "hidden lg:block")} data-min={collapsed ? "" : undefined}>
        <div className={s.sbIn}>
          {/* 折りたたみトグル */}
          <button
            type="button"
            onClick={toggle}
            className={s.sbToggle}
            title={collapsed ? "サイドバーを展開" : "サイドバーを最小化"}
            aria-label={collapsed ? "展開" : "最小化"}
          >
            {collapsed ? <ChevronsRight /> : (<><ChevronsLeft /> 最小化</>)}
          </button>

          {/* ユーザー情報 / ログインボタン */}
          {authed ? (
            <div className={s.sbUser}>
              <span className={s.av}>
                {user!.avatar_url ? (
                  <img src={user!.avatar_url} alt={user!.username} />
                ) : (
                  user!.username[0].toUpperCase()
                )}
              </span>
              {!collapsed && (
                <div>
                  <b>{user!.username}</b>
                  <span>{user!.role}</span>
                </div>
              )}
            </div>
          ) : (
            <Link
              href={`/login?next=${encodeURIComponent(pathname)}`}
              title={collapsed ? "ログイン" : undefined}
              className={s.sbLogin}
            >
              <LogIn />
              {!collapsed && "ログイン / 新規登録"}
            </Link>
          )}

          {/* 全体 */}
          <nav className={s.sbNav}>{PUBLIC_NAV.map(renderLink)}</nav>

          {/* ログインユーザー向け */}
          {authed && section("アカウント", ACCOUNT_NAV.map(renderLink))}

          {/* 大会開催者・Admin向け（大会スタッフにはダッシュボードだけ） */}
          {(isOrganizer || isStaff) &&
            section(isOrganizer ? "主催者" : "大会スタッフ", (isOrganizer ? ORGANIZER_NAV : ORGANIZER_NAV.slice(0, 1)).map(renderLink))}

          {/* Admin限定 */}
          {isAdmin && section("Admin", renderLink({ href: "/admin", label: "Admin Dashboard", icon: Shield }))}
        </div>
      </aside>

      {/* メインコンテンツ：常に表示 */}
      <div className="flex-1 min-w-0">
        {children}
      </div>
    </div>
  );
}
