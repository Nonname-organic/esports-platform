import Link from "next/link";
import { LayoutDashboard, Trophy, Target, Map as MapIcon, Swords, History } from "lucide-react";
import p from "@/components/night/profile.module.css";

export type PlayerTabId =
  | "overview" | "tournament" | "agents" | "maps" | "matches" | "history";

const TABS: Array<{ id: PlayerTabId; label: string; icon: React.ElementType }> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "tournament", label: "Tournament", icon: Trophy },
  { id: "agents", label: "Agents", icon: Target },
  { id: "maps", label: "Maps", icon: MapIcon },
  { id: "matches", label: "Matches", icon: Swords },
  { id: "history", label: "History", icon: History },
];

interface PlayerTabsProps {
  activeTab: string;
  id: string;
}

export function PlayerTabs({ activeTab, id }: PlayerTabsProps) {
  return (
    <nav className={p.ptabs} aria-label="プレイヤー詳細タブ">
      {TABS.map(({ id: tabId, label, icon: Icon }) => (
        <Link key={tabId} href={`/players/${id}?tab=${tabId}`} aria-current={activeTab === tabId ? "page" : undefined}>
          <Icon aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  );
}
