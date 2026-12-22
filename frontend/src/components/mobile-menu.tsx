"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Medal, Menu, Shield, X } from "lucide-react";
import { useAuthStore } from "@/store/auth-store";
import { useMyStaffAssignments } from "@/features/tournament-staff/api/staff-api";
import { ACCOUNT_NAV, ORGANIZER_NAV, PUBLIC_NAV, type NavItem } from "@/components/nav-items";
import { cn } from "@/lib/utils";

type Section = { title: string | null; items: NavItem[] };

// 上部のナビ（md 以上）と左のメニュー（lg 以上）が隠れる幅で、両方の行き先をまとめて出す。
// 分け方は左のメニューと同じ。ランキングは上部のナビにしか無いので、ここで足す
export function menuSections(role: string | null, isStaff: boolean): Section[] {
  const main = [...PUBLIC_NAV.slice(0, 2), { href: "/rankings", label: "ランキング", icon: Medal }, ...PUBLIC_NAV.slice(2)];
  const sections: Section[] = [{ title: null, items: main }];
  if (!role) return sections;
  sections.push({ title: "アカウント", items: ACCOUNT_NAV });
  const isOrganizer = role === "organizer" || role === "admin";
  if (isOrganizer || isStaff) {
    sections.push({ title: isOrganizer ? "主催者" : "大会スタッフ", items: isOrganizer ? ORGANIZER_NAV : ORGANIZER_NAV.slice(0, 1) });
  }
  if (role === "admin") sections.push({ title: "Admin", items: [{ href: "/admin", label: "Admin Dashboard", icon: Shield }] });
  return sections;
}

export function MobileMenu() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { isAuthenticated, user, _hasHydrated } = useAuthStore();
  const role = _hasHydrated && isAuthenticated && user ? user.role : null;
  const canOrganize = role === "organizer" || role === "admin";
  // ヘッダーは全ページに出るので、スタッフの担当は開いたときだけ読む
  const { data: staffAssignments } = useMyStaffAssignments(open && !!role && !canOrganize);
  const isStaff = (staffAssignments?.length ?? 0) > 0;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? "メニューを閉じる" : "メニューを開く"}
        className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white transition-colors"
      >
        {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </button>
      {open && (
        // ヘッダーの下を覆う。リンクの外を押すと閉じる
        <div
          className="absolute inset-x-0 top-full h-[calc(100dvh-3.5rem)] overflow-y-auto border-t border-white/10 bg-slate-950"
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
        >
          <nav id="mobile-menu" aria-label="メニュー" className="mx-auto max-w-7xl space-y-4 p-4">
            {menuSections(role, isStaff).map((s) => (
              <div key={s.title ?? "main"} className={cn("space-y-1", s.title && "border-t border-white/10 pt-4")}>
                {s.title && (
                  <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-600">{s.title}</p>
                )}
                {s.items.map(({ href, label, icon: Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                      pathname === href ? "bg-brand-500/20 text-brand-400" : "text-slate-300 hover:bg-white/5 hover:text-white",
                    )}
                  >
                    <Icon className="h-4 w-4 flex-shrink-0" />
                    {label}
                  </Link>
                ))}
              </div>
            ))}
          </nav>
        </div>
      )}
    </div>
  );
}
