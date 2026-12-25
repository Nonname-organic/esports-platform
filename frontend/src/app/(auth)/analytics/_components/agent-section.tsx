"use client";

import { useState } from "react";
import { useAnalyticsAgents } from "@/features/analytics/hooks/use-analytics";
import { useAnalyticsFilterStore } from "@/store/analytics-filter-store";
import { toneOf } from "@/components/night/tone";
import { cn } from "@/lib/utils";
import type { AgentStat } from "@/types/analytics";
import { fitSize } from "./kpi-cards";
import { Sec, cssVars } from "./sec";
import s from "./analytics.module.css";

type Metric = "win_rate" | "pick_rate" | "ban_rate" | "avg_kda";

const pct1 = (v: number) => `${(v * 100).toFixed(1)}%`;
const METRICS: Record<Metric, { label: string; color: string; fmt: (v: number) => string }> = {
  win_rate: { label: "勝率", color: "#7FB2FF", fmt: pct1 },
  pick_rate: { label: "ピック率", color: "#2DD4BF", fmt: pct1 },
  ban_rate: { label: "バン率", color: "#FF7A8A", fmt: pct1 },
  avg_kda: { label: "KDA", color: "#B9A8FF", fmt: (v) => v.toFixed(2) },
};
const KEYS = Object.keys(METRICS) as Metric[];
const RANK = ["gold", "silver", "bronze"];

const tip = (a: AgentStat) => `試合数: ${a.games} / 勝/敗: ${a.wins}/${a.losses}`;

export function AgentSection() {
  const { game, tournamentId, dateFrom, dateTo } = useAnalyticsFilterStore();
  const { data: agents, isLoading } = useAnalyticsAgents({
    game,
    tournamentId: tournamentId || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  });
  const [metric, setMetric] = useState<Metric>("win_rate");
  const cfg = METRICS[metric];
  // 選んだ指標の上位 12 体。上の 5 体は大きなカード、残りは小さなカード
  const rows = [...(agents ?? [])].sort((a, b) => b[metric] - a[metric]).slice(0, 12);

  return (
    <Sec tag="AGENTS" color="#FF7EB6" title="エージェント統計" sub="ピック率・バン率・勝率・KDA"
      right={(
        <div className="ns-seg" role="group" aria-label="指標">
          {KEYS.map((k) => (
            <button key={k} type="button" aria-pressed={metric === k} onClick={() => setMetric(k)}>
              {METRICS[k].label}
            </button>
          ))}
        </div>
      )}>
      {isLoading && <div className={s.skel} />}
      {!isLoading && rows.length === 0 && <p className={s.none}>エージェントデータがありません</p>}
      {rows.length > 0 && (
        <>
          <div className={s.top5}>
            {rows.slice(0, 5).map((a, i) => (
              <article key={a.agent} className={cn(s.kc, s.ag)} data-rank={RANK[i]} title={tip(a)}>
                <div className={s.bg} />
                <div className={s.art}><span className={s.mono} aria-hidden>{a.agent.charAt(0)}</span></div>
                <div className={s.top}>
                  <span className={s.rk}>{i + 1}</span>
                  <span className={s.lbl}>{cfg.label}</span>
                </div>
                <p className={s.anm} style={{ fontSize: fitSize(a.agent, 186) }}>{a.agent}</p>
                <p className={s.v}>{cfg.fmt(a[metric])}</p>
                <dl>
                  {KEYS.filter((k) => k !== metric).map((k) => (
                    <div key={k}><dt>{METRICS[k].label}</dt><dd>{METRICS[k].fmt(a[k])}</dd></div>
                  ))}
                  <div><dt>勝/敗</dt><dd>{a.wins}/{a.losses}</dd></div>
                </dl>
              </article>
            ))}
          </div>
          {rows.length > 5 && (
            <ul className={s.mini}>
              {rows.slice(5).map((a, i) => {
                const [t1, t2] = toneOf(a.agent);
                return (
                  <li key={a.agent} style={cssVars({ "--c": cfg.color, "--t1": t1, "--t2": t2 })} title={tip(a)}>
                    <span className={s.mag} aria-hidden>{a.agent.charAt(0)}</span>
                    <span className={s.r}>#{i + 6}</span>
                    <b>{a.agent}</b>
                    <span className={s.v}>{cfg.fmt(a[metric])}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </Sec>
  );
}
