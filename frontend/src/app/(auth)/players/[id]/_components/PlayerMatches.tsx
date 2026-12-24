"use client";

import { useMemo, useState } from "react";
import { Swords, Search, ChevronDown } from "lucide-react";
import p from "@/components/night/profile.module.css";
import { usePlayerMatchHistory } from "@/features/players/hooks/use-player";
import { MatchTable, type MatchRow } from "./shared/match-table";
import { EmptyState } from "./shared/empty-state";

type ResultFilter = "all" | "win" | "loss";

export function PlayerMatches({ playerId }: { playerId: string }) {
  const [mapFilter, setMapFilter] = useState("");
  const [agentFilter, setAgentFilter] = useState("");
  const [resultFilter, setResultFilter] = useState<ResultFilter>("all");

  const { data: history, isLoading } = usePlayerMatchHistory(playerId);

  const rawRows: MatchRow[] = useMemo(() =>
    (history?.data ?? []).map((m) => ({
      id: m.id,
      agent: m.agent, map_name: m.map_name,
      won: m.result === "win" ? true : m.result === "loss" ? false : null,
      kills: m.kills, deaths: m.deaths, assists: m.assists,
      kd: m.deaths ? m.kills / m.deaths : m.kills, kda: m.kda, acs: m.score,
      played_at: m.played_at,
    })), [history]);

  const mapOptions = useMemo(() => Array.from(new Set(rawRows.map((r) => r.map_name).filter(Boolean))) as string[], [rawRows]);
  const agentOptions = useMemo(() => Array.from(new Set(rawRows.map((r) => r.agent).filter(Boolean))) as string[], [rawRows]);

  const rows = rawRows.filter((r) => {
    if (mapFilter && r.map_name !== mapFilter) return false;
    if (agentFilter && r.agent !== agentFilter) return false;
    if (resultFilter === "win" && r.won !== true) return false;
    if (resultFilter === "loss" && r.won !== false) return false;
    return true;
  });

  const filtered = mapFilter || agentFilter || resultFilter !== "all";

  return (
    <>
      <div className={p.th2}>
        <span className="ns-hi"><Swords aria-hidden /></span>
        <div><h2>Matches</h2><p>大会の試合履歴</p></div>
      </div>

      {/* フィルタ */}
      <div className={p.mf}>
        <span className={p.flb}><Search aria-hidden />絞り込み</span>
        <label className="ns-selw">
          <select value={mapFilter} onChange={(e) => setMapFilter(e.target.value)} aria-label="マップ">
            <option value="">全Map</option>
            {mapOptions.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <ChevronDown aria-hidden />
        </label>
        <label className="ns-selw">
          <select value={agentFilter} onChange={(e) => setAgentFilter(e.target.value)} aria-label="エージェント">
            <option value="">全Agent</option>
            {agentOptions.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <ChevronDown aria-hidden />
        </label>
        <label className="ns-selw">
          <select value={resultFilter} onChange={(e) => setResultFilter(e.target.value as ResultFilter)} aria-label="勝敗">
            <option value="all">勝敗すべて</option>
            <option value="win">勝利のみ</option>
            <option value="loss">敗北のみ</option>
          </select>
          <ChevronDown aria-hidden />
        </label>
        {filtered && (
          <button type="button" className="ns-btn-line" data-small
            onClick={() => { setMapFilter(""); setAgentFilter(""); setResultFilter("all"); }}>クリア</button>
        )}
      </div>

      {isLoading ? (
        <div>{Array.from({ length: 6 }).map((_, i) => <div key={i} className={p.skel} style={{ height: 48, marginTop: 8 }} />)}</div>
      ) : rows.length === 0 ? (
        <EmptyState icon={Swords} title="試合データがありません" desc="大会参加後に表示されます。" />
      ) : (
        <MatchTable rows={rows} />
      )}
    </>
  );
}
