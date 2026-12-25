"use client";

import { useAnalyticsHeatmap } from "@/features/analytics/hooks/use-analytics";
import { useAnalyticsFilterStore } from "@/store/analytics-filter-store";
import { toneOf } from "@/components/night/tone";
import { cn } from "@/lib/utils";
import { MapAgentFilter } from "./map-agent-filter";
import { Sec, cssVars } from "./sec";
import s from "./analytics.module.css";

/** 勝率の色：40% 未満は赤、50% までは紫、それより上は青緑（凡例と同じ区切り） */
const heat = (wr: number) =>
  wr < 0.4 ? { bg: `rgba(255,122,138,${Math.min(1, 0.22 + (0.4 - wr) * 4).toFixed(2)})`, fg: "#FFE4E8" }
  : wr <= 0.5 ? { bg: `rgba(185,168,255,${(0.12 + (wr - 0.4) * 1.6).toFixed(2)})`, fg: "#F5F3FF" }
  : { bg: `rgba(45,212,191,${Math.min(1, 0.2 + (wr - 0.5) * 3).toFixed(2)})`, fg: "#E6FFFA" };

const LEGEND: [string, string][] = [
  ["< 40%", "rgba(255,122,138,.6)"],
  ["40–50%", "rgba(185,168,255,.32)"],
  ["> 50%", "rgba(45,212,191,.6)"],
];

export function HeatMapSection() {
  const { game, tournamentId, heatMap: map, heatAgent: agent, setHeatMap, setHeatAgent } = useAnalyticsFilterStore();
  const { data, isLoading } = useAnalyticsHeatmap({
    game,
    tournamentId: tournamentId || undefined,
  });
  // マップで絞るとその行だけ、エージェントで絞るとその列だけになる。選択肢はこのヒートマップに出てくるもの
  const all = data ?? [];
  const cells = all.filter((c) => (!map || c.map_name === map) && (!agent || c.agent === agent));
  const maps = [...new Set(cells.map((c) => c.map_name))].sort();
  const agents = [...new Set(cells.map((c) => c.agent))].sort();
  const lookup = new Map(cells.map((c) => [`${c.map_name}|${c.agent}`, c]));

  return (
    <Sec tag="HEATMAP" color="#7FB2FF" title="MAP × Agent ヒートマップ" sub="各MAPでのエージェント勝率分布">
      <MapAgentFilter
        label="ヒートマップ"
        maps={all.map((c) => c.map_name)}
        agents={all.map((c) => c.agent)}
        map={map}
        agent={agent}
        onMap={setHeatMap}
        onAgent={setHeatAgent}
      />
      {isLoading && <div className={s.skel} />}
      {!isLoading && cells.length === 0 && (
        <p className={s.none}>{map || agent ? "条件に合うデータがありません" : "ヒートマップデータがありません"}</p>
      )}
      {!isLoading && cells.length > 0 && (
        <div className={cn(s.kc, s.hm)}>
          {/* 列が多いと表だけ横に動かす（カードの余白は残す） */}
          <div className={s.hsc}>
            <table>
              <thead>
                <tr>
                  <th>MAP \ Agent</th>
                  {agents.map((a) => {
                    const [t1, t2] = toneOf(a);
                    return <th key={a}><i aria-hidden style={cssVars({ "--t1": t1, "--t2": t2 })}>{a.charAt(0)}</i>{a}</th>;
                  })}
                </tr>
              </thead>
              <tbody>
                {maps.map((m) => (
                  <tr key={m}>
                    <td data-mp style={cssVars({ "--mc": toneOf(m)[0] })}>{m}</td>
                    {agents.map((a) => {
                      const cell = lookup.get(`${m}|${a}`);
                      if (!cell) return <td key={a} className={s.hx} data-no>—</td>;
                      const wr = cell.win_rate;
                      const h = heat(wr);
                      return (
                        <td key={a} className={s.hx} data-hi={wr > 0.5 || undefined} style={cssVars({ "--bgc": h.bg, "--fc": h.fg })}
                          title={`${m} × ${a}: ${(wr * 100).toFixed(1)}% (${cell.games}試合)`}>
                          {Math.round(wr * 100)}%
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={s.hlg}>
            <span>勝率</span>
            {LEGEND.map(([label, c]) => (
              <span key={label}><i style={cssVars({ "--c": c })} />{label}</span>
            ))}
          </div>
        </div>
      )}
    </Sec>
  );
}
