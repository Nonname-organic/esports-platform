"use client";

import Link from "next/link";
import { Trophy, LogOut, LogIn } from "lucide-react";
import { useAuthStore } from "@/store/auth-store";
import { NotificationBell } from "@/components/notification-bell";
import { GlobalSearch } from "@/components/global-search";
import { MobileMenu } from "@/components/mobile-menu";

export function Header() {
  const { user, isAuthenticated, logout } = useAuthStore();

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-slate-950/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4">
        {/* 左のメニューが隠れる幅（lg 未満）では、ここから同じ行き先を開く */}
        <MobileMenu />
        <Link href="/" className="flex flex-shrink-0 items-center gap-2 font-bold text-white">
          <Trophy className="h-5 w-5 text-brand-500" />
          <span className="hidden sm:block">AXELIA</span>
        </Link>

        {/* 主要ナビ */}
        <nav className="hidden flex-shrink-0 items-center gap-1 md:flex">
          <Link href="/tournaments" className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-400 hover:text-white transition-colors">大会一覧</Link>
          <Link href="/scout" className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-400 hover:text-white transition-colors">スカウト</Link>
          <Link href="/rankings" className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-400 hover:text-white transition-colors">ランキング</Link>
          <Link href="/analytics" className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-400 hover:text-white transition-colors">統計</Link>
        </nav>

        {/* グローバル検索 */}
        <div className="flex flex-1 justify-center">
          <GlobalSearch />
        </div>

        <div className="flex flex-shrink-0 items-center gap-2">
          <NotificationBell />
          {isAuthenticated && user ? (
            <div className="flex items-center gap-2">
              {/* プロフィールから開く設定は、左のメニューの「設定」と同じページ */}
              <Link
                href="/settings"
                aria-label="設定"
                title="設定"
                className="flex items-center gap-2 rounded-lg px-1 py-0.5 hover:bg-white/5 transition-colors"
              >
                <div className="hidden sm:block text-right">
                  <p className="text-xs font-semibold text-white">{user.username}</p>
                  <p className="text-[10px] text-slate-500">{user.role}</p>
                </div>
                {user.avatar_url ? (
                  <img
                    src={user.avatar_url}
                    alt={user.username}
                    className="h-7 w-7 rounded-full object-cover"
                  />
                ) : (
                  <div className="h-7 w-7 rounded-full bg-brand-500/20 flex items-center justify-center">
                    <span className="text-xs font-bold text-brand-400">
                      {user.username[0].toUpperCase()}
                    </span>
                  </div>
                )}
              </Link>
              <button
                onClick={logout}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white transition-colors"
                aria-label="ログアウト"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-600 transition-colors"
            >
              <LogIn className="h-4 w-4" />
              <span>ログイン</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
