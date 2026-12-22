import type { ElementType } from "react";
import { LayoutDashboard, BarChart3, Plus, Shield, Users, Trophy, Search, Settings } from "lucide-react";

export type NavItem = { href: string; label: string; icon: ElementType };

// 左のメニュー（(auth)/layout.tsx）と、スマホのメニュー（mobile-menu.tsx）の行き先

// 誰でも見える
export const PUBLIC_NAV: NavItem[] = [
  { href: "/tournaments", label: "大会一覧", icon: Trophy },
  { href: "/scout", label: "スカウト", icon: Search },
  { href: "/analytics", label: "統計分析", icon: BarChart3 },
];

// ログインユーザー向け
export const ACCOUNT_NAV: NavItem[] = [
  { href: "/teams", label: "マイチーム", icon: Shield },
  { href: "/teams/create", label: "チームを作成", icon: Plus },
  { href: "/players/create", label: "プレイヤー", icon: Users },
  { href: "/settings", label: "設定", icon: Settings },
];

// 大会開催者・Admin向け
export const ORGANIZER_NAV: NavItem[] = [
  { href: "/dashboard", label: "ダッシュボード", icon: LayoutDashboard },
  { href: "/organizer/tournaments/create", label: "大会を作成", icon: Plus },
];
