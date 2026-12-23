"use client";

import { Filter } from "lucide-react";
import { useAnalyticsAgents, useAnalyticsWinRate } from "@/features/analytics/hooks/use-analytics";
import { useAnalyticsFilterStore } from "@/store/analytics-filter-store";

const SELECT =
  "rounded-lg border border-white/10 bg-slate-800 px-3 py-1.5 text-xs text-slate-300 outline-none focus:border-brand-500";

// 大会や期間を変えて選んだ値が一覧から消えても、選んだまま見えるよう残す（結果は「条件に合う〜がありません」）
const withSelected = (names: string[], value: string) =>
  value && !names.includes(value) ? [...names, value] : names;

/** マップ別の構成とヒートマップを、マップ・エージェントで絞り込む */
export function MapAgentFilter() {
  const { game, tournamentId, dateFrom, dateTo, map, agent, setMap, setAgent } = useAnalyticsFilterStore();
  // MAP別傾向・エージェント統計と同じ条件なので、取得済みの結果がそのまま使われる
  const params = {
    game,
    tournamentId: tournamentId || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  };
  const { data: winRate } = useAnalyticsWinRate(params);
  const { data: agentStats } = useAnalyticsAgents(params);
  const maps = withSelected((winRate?.by_map ?? []).map((m) => m.map_name).sort(), map);
  const agents = withSelected((agentStats ?? []).map((a) => a.agent).sort(), agent);

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-slate-900/60 px-4 py-3">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
        <Filter className="h-3.5 w-3.5" />
        マップ別の構成・ヒートマップの絞り込み
      </div>
      <select aria-label="マップで絞り込む" value={map} onChange={(e) => setMap(e.target.value)} className={SELECT}>
        <option value="">すべてのマップ</option>
        {maps.map((m) => (
          <option key={m} value={m}>{m}</option>
        ))}
      </select>
      <select aria-label="エージェントで絞り込む" value={agent} onChange={(e) => setAgent(e.target.value)} className={SELECT}>
        <option value="">すべてのエージェント</option>
        {agents.map((a) => (
          <option key={a} value={a}>{a}</option>
        ))}
      </select>
    </div>
  );
}
