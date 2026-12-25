"use client";

import { useAnalyticsWinRate } from "@/features/analytics/hooks/use-analytics";
import { useAnalyticsFilterStore } from "@/store/analytics-filter-store";
import { toneOf } from "@/components/night/tone";
import { cn } from "@/lib/utils";
import { Sec, cssVars } from "./sec";
import s from "./analytics.module.css";

export function MapSection() {
  const { game, tournamentId, dateFrom, dateTo } = useAnalyticsFilterStore();
  const { data, isLoading } = useAnalyticsWinRate({
    game,
    tournamentId: tournamentId || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  });
  const maps = [...(data?.by_map ?? [])].sort((a, b) => b.total_games - a.total_games);

  return (
    <Sec tag="MAPS" color="#B9A8FF" title="MAP別傾向" sub="試合数と競り合いの度合い">
      {isLoading && <div className={s.skel} />}
      {!isLoading && maps.length === 0 && <p className={s.none}>MAPデータがありません</p>}
      {maps.length > 0 && (
        <div className={s.maps}>
          {maps.map((m, i) => {
            // 攻撃/守備の勝率は開始サイドが記録されていないと出せない。
            // 以前はteam1/team2の勝数を攻撃/守備として表示していたが
            // 実態と一致しないため、サイドに依存しない指標に変更した
            const margin = m.avg_round_margin;
            const closePct = Math.round(m.close_game_rate * 100);
            const dur = m.avg_duration_seconds ? `${Math.floor(m.avg_duration_seconds / 60)}分` : "—";
            const name = m.map_name || m.map_id;
            const [c, d] = toneOf(name);
            return (
              <article key={m.map_id} className={cn(s.kc, s.mp)} data-lead={i === 0 || undefined}
                style={cssVars({ "--mc": c, "--md": d, "--rim": `linear-gradient(140deg, ${c}, rgba(255,255,255,.08) 45%, ${c})` })}>
                <div className={s.bg} />
                <div className={s.top}>
                  <h3>{name}</h3>
                  <span className={s.no}>#{i + 1}</span>
                </div>
                <p className={s.gm}>{m.total_games}<small>試合</small></p>
                <p className={s.ps}>
                  <span>平均ラウンド差 <b data-hi={(margin != null && margin <= 4) || undefined}>{margin != null ? margin.toFixed(1) : "—"}</b></span>
                  <span>接戦率 <b data-hi={closePct >= 50 || undefined}>{closePct}%</b></span>
                  <span>平均時間 <b>{dur}</b></span>
                </p>
              </article>
            );
          })}
        </div>
      )}
    </Sec>
  );
}
