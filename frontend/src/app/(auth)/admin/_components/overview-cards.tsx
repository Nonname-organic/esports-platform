"use client";

import type { CSSProperties } from "react";
import { Trophy, Users, Swords, User2, TrendingUp, TrendingDown } from "lucide-react";
import s from "@/components/night/admin.module.css";
import type { AdminOverview } from "@/types/admin";

function TrendBadge({ value }: { value: number }) {
  const isPos = value >= 0;
  return (
    <span className={s.tb} data-dn={!isPos || undefined}>
      {isPos ? <TrendingUp aria-hidden /> : <TrendingDown aria-hidden />}
      {isPos ? "+" : ""}{value.toFixed(1)}%
    </span>
  );
}

interface KpiCardProps {
  icon: React.ElementType;
  /** アイコンの色 */
  c: string;
  label: string;
  value: string | number;
  sub?: string;
  trend?: number;
  highlight?: boolean;
}

function KpiCard({ icon: Icon, c, label, value, sub, trend, highlight }: KpiCardProps) {
  return (
    <div className={s.k6} data-hl={highlight || undefined}>
      <div className={s.top}>
        <span className={s.ki} style={{ "--c": c } as CSSProperties}><Icon aria-hidden /></span>
        {trend !== undefined && <TrendBadge value={trend} />}
      </div>
      <p>{label}</p>
      <b>{typeof value === "number" ? value.toLocaleString() : value}</b>
      {sub && <small>{sub}</small>}
    </div>
  );
}

interface OverviewCardsProps {
  overview: AdminOverview;
}

export function OverviewCards({ overview }: OverviewCardsProps) {
  return (
    <div className={s.kpi6}>
      <KpiCard icon={Users} c="#A78BFA" label="MAU" value={overview.mau.toLocaleString()} sub="月間アクティブユーザー" trend={overview.mau_trend} highlight />
      <KpiCard icon={User2} c="#34D399" label="DAU" value={overview.dau.toLocaleString()} sub="日間アクティブユーザー" trend={overview.dau_trend} />
      <KpiCard icon={Trophy} c="#FACC15" label="総大会数" value={overview.total_tournaments.toLocaleString()} />
      <KpiCard icon={Swords} c="#C084FC" label="総試合数" value={overview.total_matches.toLocaleString()} />
      <KpiCard icon={Users} c="#22D3EE" label="総チーム数" value={overview.total_teams.toLocaleString()} />
      <KpiCard icon={User2} c="#F472B6" label="総プレイヤー数" value={overview.total_players.toLocaleString()} />
    </div>
  );
}
