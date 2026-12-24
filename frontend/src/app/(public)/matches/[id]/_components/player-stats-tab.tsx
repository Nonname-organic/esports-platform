"use client";

import { useState } from "react";
import m from "@/components/night/match.module.css";
import type { MatchDetail, PlayerStat } from "@/types/match";

interface PlayerStatsTabProps {
  match: MatchDetail;
}

/**
 * スコアボードから取得できる項目のみを扱う。
 * HS% / KAST / ADR はゲーム内スコアボードに出ないため保持しない。
 */
interface AggStat extends PlayerStat {
  acs: number;
  kpr: number;
  dpr: number;
  apr: number;
  fbRate: number;
  kda: number;
  rounds: number;
}

function aggregatePlayerStats(match: MatchDetail): AggStat[] {
  const map = new Map<string, AggStat>();
  let totalRounds = 0;

  for (const game of match.games) {
    const rounds = game.team1_score + game.team2_score;
    totalRounds += rounds;
    for (const p of game.player_stats) {
      const ex = map.get(p.player_id);
      if (ex) {
        ex.kills += p.kills;
        ex.deaths += p.deaths;
        ex.assists += p.assists;
        ex.score += p.score;
        ex.first_bloods += p.first_bloods;
        ex.rounds += rounds;
      } else {
        map.set(p.player_id, { ...p, acs: 0, kpr: 0, dpr: 0, apr: 0, fbRate: 0, kda: 0, rounds });
      }
    }
  }

  return Array.from(map.values()).map((p) => {
    const rounds = Math.max(p.rounds, 1);
    const kda = (p.kills + p.assists) / Math.max(p.deaths, 1);
    return {
      ...p,
      acs: Math.round(p.score / rounds),
      kpr: Math.round((p.kills / rounds) * 100) / 100,
      dpr: Math.round((p.deaths / rounds) * 100) / 100,
      apr: Math.round((p.assists / rounds) * 100) / 100,
      fbRate: Math.round((p.first_bloods / rounds) * 100),
      kda: Math.round(kda * 100) / 100,
    };
  });
}

type SortKey = "acs" | "kills" | "kda" | "fbRate" | "first_bloods";

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: "acs", label: "ACS" },
  { key: "kills", label: "Kills" },
  { key: "kda", label: "KDA" },
  { key: "fbRate", label: "FB%" },
];

export function PlayerStatsTab({ match }: PlayerStatsTabProps) {
  const [sortKey, setSortKey] = useState<SortKey>("acs");

  const stats = aggregatePlayerStats(match);
  const t1Stats = stats.filter((p) => p.team_id === match.team1?.id).sort((a, b) => b[sortKey] - a[sortKey]);
  const t2Stats = stats.filter((p) => p.team_id === match.team2?.id).sort((a, b) => b[sortKey] - a[sortKey]);

  const maxACS = Math.max(...stats.map((s) => s.acs), 1);

  const renderTable = (players: AggStat[], teamName: string) => (
    <div className={m.pss}>
      <p className={m.pssHd}>{teamName}</p>
      <div className={m.pssBd}>
        <table className="ns-tbl" style={{ minWidth: 640 }}>
          <thead>
            <tr>
              <th>プレイヤー</th>
              <th data-r="">ACS</th>
              <th data-r="">K</th>
              <th data-r="">D</th>
              <th data-r="">A</th>
              <th data-r="">KDA</th>
              <th data-r="">FB</th>
              <th data-r="">FB%</th>
            </tr>
          </thead>
          <tbody>
            {players.map((p, i) => (
              <tr key={p.player_id} data-top={i === 0 ? "" : undefined}>
                <td>
                  {p.agent && <span className={m.ag3}>{p.agent}</span>}
                  <span className={m.pn2}>
                    <b>{p.player_name}</b>
                    {i === 0 && <span className={m.topTag}>TOP</span>}
                    <span className={m.acsb} aria-hidden="true"><i style={{ width: `${(p.acs / maxACS) * 100}%` }} /></span>
                  </span>
                </td>
                <td data-r="" data-n="">{p.acs}</td>
                <td data-r="" data-n="">{p.kills}</td>
                <td data-r="" data-n="">{p.deaths}</td>
                <td data-r="" data-n="">{p.assists}</td>
                <td data-r="" data-n="">{p.kda.toFixed(2)}</td>
                <td data-r="" data-n="">{p.first_bloods}</td>
                <td data-r="" data-n="">{p.fbRate}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div>
      <div className={m.sortb}>
        <span>ソート:</span>
        {SORT_OPTIONS.map(({ key, label }) => (
          <button key={key} type="button" aria-pressed={sortKey === key} onClick={() => setSortKey(key)}>
            {label}
          </button>
        ))}
      </div>

      {renderTable(t1Stats, match.team1?.name ?? "Team 1")}
      {renderTable(t2Stats, match.team2?.name ?? "Team 2")}
    </div>
  );
}
