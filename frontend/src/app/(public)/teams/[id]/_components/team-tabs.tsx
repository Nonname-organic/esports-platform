import Link from "next/link";
import { LayoutDashboard, Users, Swords, BarChart2, Trophy, Crosshair } from "lucide-react";
import p from "@/components/night/profile.module.css";

export type TeamTabId = "overview" | "career" | "players" | "rivals" | "matches" | "analytics";

const TABS: Array<{ id: TeamTabId; label: string; icon: React.ElementType }> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "career", label: "Career", icon: Trophy },
  { id: "players", label: "Roster", icon: Users },
  { id: "rivals", label: "Rivals", icon: Crosshair },
  { id: "matches", label: "Matches", icon: Swords },
  { id: "analytics", label: "Analytics", icon: BarChart2 },
];

interface TeamTabsProps {
  activeTab: string;
  id: string;
}

export function TeamTabs({ activeTab, id }: TeamTabsProps) {
  return (
    <nav className={p.ptabs} aria-label="チーム詳細タブ">
      {TABS.map(({ id: tabId, label, icon: Icon }) => (
        <Link key={tabId} href={`/teams/${id}?tab=${tabId}`} aria-current={activeTab === tabId ? "page" : undefined}>
          <Icon aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  );
}
