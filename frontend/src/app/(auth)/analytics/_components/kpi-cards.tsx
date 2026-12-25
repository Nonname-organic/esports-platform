"use client";

import type { ReactNode } from "react";
import { Activity, Clock, Crosshair, Swords, Trophy, Users, type LucideIcon } from "lucide-react";
import { useAnalyticsWinRate } from "@/features/analytics/hooks/use-analytics";
import { useAnalyticsFilterStore } from "@/store/analytics-filter-store";
import { cssVars } from "./sec";
import s from "./analytics.module.css";

// 6 枚を扇形に傾ける（左から）
const R = [-6, -3.6, -1.2, 1.2, 3.6, 6];
const Y = [34, 12, 0, 0, 12, 34];

/** 名前の長さに合わせて、カードの幅に収まる文字の大きさ */
export const fitSize = (name: string, width: number) => Math.min(34, Math.floor(width / (name.length * 0.74)));

export function KpiCards() {
  const { game, tournamentId, dateFrom, dateTo } = useAnalyticsFilterStore();
  const { data, isLoading } = useAnalyticsWinRate({
    game,
    tournamentId: tournamentId || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  });

  if (isLoading) {
    return (
      <div className={s.fan}>
        {R.map((r) => <div key={r} className={s.fanSkel} />)}
      </div>
    );
  }
  if (!data?.overview) return null;

  const kpi = data.overview;
  const durationMin = kpi.avg_match_duration_seconds
    ? Math.round(kpi.avg_match_duration_seconds / 60)
    : null;
  const agent = kpi.most_played_agent;
  // 全体勝率は「どちらのチームがteam1列にいたか」でしか数えられず、
  // 閲覧者の視点によって意味が変わるため表示しない。代わりに視点に
  // 依存しない平均ラウンド差（試合の競り合い具合）を出す
  const cards: [string, LucideIcon, string, ReactNode, string?][] = [
    ["#2DD4BF", Activity, "平均ラウンド差", kpi.avg_round_margin != null ? kpi.avg_round_margin.toFixed(1) : "—", "小さいほど接戦"],
    ["#B9A8FF", Swords, "総試合数", kpi.total_matches.toLocaleString(), `${kpi.total_games.toLocaleString()} ゲーム`],
    ["#F3C969", Trophy, "大会数", kpi.total_tournaments.toLocaleString()],
    ["#7FB2FF", Users, "参加チーム", kpi.active_teams.toLocaleString(), `${kpi.active_players.toLocaleString()} プレイヤー`],
    ["#FF7A8A", Clock, "平均試合時間", durationMin ? <>{durationMin}<em>分</em></> : "—"],
    ["#FF7EB6", Crosshair, "最多使用エージェント", agent ?? "—", kpi.most_played_map ? `人気MAP: ${kpi.most_played_map}` : undefined],
  ];

  return (
    <div className={s.fan}>
      {cards.map(([c, Icon, label, value, sub], i) => (
        <div key={label} className={s.kc} style={cssVars({ "--c": c, "--r": `${R[i]}deg`, "--y": `${Y[i]}px` })}>
          <span className={s.ic0}><Icon aria-hidden /></span>
          <p className={s.k}>{label}</p>
          {i === 5 && agent ? (
            <b data-nm style={{ fontSize: fitSize(agent, 136) }}>{agent}</b>
          ) : (
            <b>{value}</b>
          )}
          <small>{sub ?? "\u00a0"}</small>
        </div>
      ))}
    </div>
  );
}
