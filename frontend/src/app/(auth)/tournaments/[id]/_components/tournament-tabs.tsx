import Link from "next/link";
import { LayoutDashboard, Swords, Trophy, ListOrdered, BarChart2, ScrollText } from "lucide-react";
import s from "./detail.module.css";

export type TabId = "overview" | "matches" | "bracket" | "standings" | "rules" | "analytics";

const TABS: Array<{ id: TabId; label: string; icon: React.ElementType }> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "matches", label: "Matches", icon: Swords },
  { id: "bracket", label: "Bracket", icon: Trophy },
  { id: "standings", label: "Standings", icon: ListOrdered },
  { id: "rules", label: "Rules", icon: ScrollText },
  { id: "analytics", label: "Analytics", icon: BarChart2 },
];

interface TournamentTabsProps {
  activeTab: string;
  id: string;
}

export function TournamentTabs({ activeTab, id }: TournamentTabsProps) {
  return (
    <nav className={s.tabs} aria-label="大会詳細タブ">
      {TABS.map(({ id: tabId, label, icon: Icon }) => (
        <Link
          key={tabId}
          href={`/tournaments/${id}?tab=${tabId}`}
          aria-current={activeTab === tabId ? "page" : undefined}
        >
          <Icon aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  );
}
