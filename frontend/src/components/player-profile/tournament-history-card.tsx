"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { History, Star } from "lucide-react";
import p from "@/components/night/profile.module.css";
import { usePlayerHistory } from "@/features/player-profile/hooks/use-player-profile";

/** 順位ごとの表示名と、時間軸の点の色 */
const PLACEMENT: Record<string, { label: string; color: string }> = {
  champion: { label: "優勝", color: "#facc15" },
  runner_up: { label: "準優勝", color: "#cbd5e1" },
  top4: { label: "ベスト4", color: "#f59e0b" },
  participated: { label: "参加", color: "#94a3b8" },
};

function fmtDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("ja-JP", { year: "numeric", month: "short" });
}

/** Tournament History: 大会履歴タイムライン（placement / team / date）。 */
export function TournamentHistoryCard({ playerId }: { playerId: string }) {
  const { data: items } = usePlayerHistory(playerId);
  if (!items || items.length === 0) return null;

  return (
    <section className="ns-panel">
      <h2 className={p.h2i}><History aria-hidden />Tournament History</h2>
      <div className={p.thist}>
        {items.map((h) => {
          const key = h.placement && PLACEMENT[h.placement] ? h.placement : "participated";
          const pl = PLACEMENT[key];
          return (
            <Link key={h.tournament_id} href={`/tournaments/${h.tournament_id}`} style={{ "--pc": pl.color } as CSSProperties}>
              <span className={p.pl} data-p={key}>{pl.label}</span>
              <span className={p.tn}>
                {h.tournament_name}
                {h.team_name && <small>{h.team_name}</small>}
              </span>
              {h.is_mvp && <Star aria-label="MVP" />}
              <time>{fmtDate(h.ended_at)}</time>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
