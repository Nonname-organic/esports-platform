"use client";

import {
  useAnalyticsAgents,
  useAnalyticsMapCompositions,
  useAnalyticsWinRate,
} from "@/features/analytics/hooks/use-analytics";
import { useAnalyticsFilterStore } from "@/store/analytics-filter-store";
import { toneOf } from "@/components/night/tone";
import { cn } from "@/lib/utils";
import { MapAgentFilter } from "./map-agent-filter";
import { Sec, cssVars } from "./sec";
import s from "./analytics.module.css";

const pct = (v: number) => `${Math.round(v * 100)}%`;

export function CompositionSection() {
  const {
    game, tournamentId, dateFrom, dateTo,
    compMap: map, compAgent: agent, setCompMap, setCompAgent,
  } = useAnalyticsFilterStore();
  const params = {
    game,
    tournamentId: tournamentId || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  };
  // エージェントはサーバーで絞る（各マップ上位 5 件の外にある構成も拾うため）。マップは全マップぶん届いているのでここで絞る
  const { data, isLoading } = useAnalyticsMapCompositions({ ...params, agent: agent || undefined });
  const maps = (data ?? []).filter((m) => !map || m.map_name === map);
  // 選択肢は MAP別傾向・エージェント統計と同じ条件の結果（取得済みのものがそのまま使われる）
  const { data: winRate } = useAnalyticsWinRate(params);
  const { data: agentStats } = useAnalyticsAgents(params);

  return (
    <Sec tag="COMPOSITIONS" color="#F3C969" title="マップ別の構成"
      sub={<>マップごとに、よく使われた 5 体の組み合わせ（使用回数・勝率）{agent && `・${agent} を含むものだけ`}</>}>
      <MapAgentFilter
        label="マップ別の構成"
        maps={(winRate?.by_map ?? []).map((m) => m.map_name)}
        agents={(agentStats ?? []).map((a) => a.agent)}
        map={map}
        agent={agent}
        onMap={setCompMap}
        onAgent={setCompAgent}
      />
      {isLoading && <div className={s.skel} />}
      {!isLoading && maps.length === 0 && (
        <p className={s.none}>{map || agent ? "条件に合う構成がありません" : "構成のデータがありません"}</p>
      )}
      {!isLoading && maps.length > 0 && (
        <div className={s.cps}>
          {maps.map((m) => (
            <div key={m.map_id} className={cn(s.kc, s.cp)} style={cssVars({ "--mc": toneOf(m.map_name)[0] })}>
              <div className={s.cth}>
                <h3>{m.map_name}</h3>
                <span>延べ {m.team_games} チーム</span>
              </div>
              <ol>
                {m.compositions.map((c) => (
                  <li key={c.agents.join("/")}>
                    <div className={s.hand}>
                      {c.agents.map((a, i) => {
                        const [t1, t2] = toneOf(a);
                        return (
                          <span key={`${a}-${i}`} data-i={i + 1} data-hit={a === agent || undefined}
                            style={cssVars({ "--t1": t1, "--t2": t2 })}>
                            <i aria-hidden>{a.charAt(0)}</i>
                            <b>{a}</b>
                          </span>
                        );
                      })}
                    </div>
                    <p className={s.st}>
                      <span><b>{c.games}</b>回（{pct(c.pick_rate)}）</span>
                      <span className={s.w} data-lo={c.win_rate < 0.5 || undefined}>勝率 <b>{pct(c.win_rate)}</b></span>
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}
    </Sec>
  );
}
