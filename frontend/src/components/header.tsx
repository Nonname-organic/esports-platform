"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, LogIn } from "lucide-react";
import { useAuthStore } from "@/store/auth-store";
import { NotificationBell } from "@/components/notification-bell";
import { GlobalSearch } from "@/components/global-search";
import { MobileMenu } from "@/components/mobile-menu";
import s from "./chrome.module.css";

const TOP_NAV = [
  { href: "/tournaments", label: "大会一覧" },
  { href: "/scout", label: "スカウト" },
  { href: "/rankings", label: "ランキング" },
  { href: "/analytics", label: "統計" },
];

export function Header() {
  const { user, isAuthenticated, logout } = useAuthStore();
  const pathname = usePathname();

  return (
    <header className={s.hd}>
      <div className={s.hdIn}>
        {/* 左のメニューが隠れる幅（lg 未満）では、ここから同じ行き先を開く */}
        <MobileMenu />
        <Link href="/" className={s.logo} aria-label="AXELIA">
          <img src="/brand/axelia-logo.png" alt="" width={32} height={28} />
          <span>AXELIA</span>
        </Link>

        {/* 主要ナビ */}
        <nav className={s.hnav} aria-label="主要ナビ">
          {TOP_NAV.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href || pathname.startsWith(`${href}/`) ? "page" : undefined}
            >
              {label}
            </Link>
          ))}
        </nav>

        {/* グローバル検索 */}
        <div className={s.hsearch}>
          <GlobalSearch />
        </div>

        <div className={s.hact}>
          <NotificationBell />
          {isAuthenticated && user ? (
            <>
              {/* プロフィールから開く設定は、左のメニューの「設定」と同じページ */}
              <Link href="/settings" aria-label="設定" title="設定" className={s.me}>
                <span className={s.who}>
                  <b>{user.username}</b>
                  <span>{user.role}</span>
                </span>
                <span className={s.av}>
                  {user.avatar_url ? (
                    <img src={user.avatar_url} alt={user.username} />
                  ) : (
                    user.username[0].toUpperCase()
                  )}
                </span>
              </Link>
              <button type="button" onClick={logout} className={s.iconBtn} aria-label="ログアウト">
                <LogOut />
              </button>
            </>
          ) : (
            // ログイン後は今のページへ戻す（左のメニューはログイン後だけなので、入口はここ）
            <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="ns-btn ns-btn-sm">
              <LogIn />
              ログイン
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
