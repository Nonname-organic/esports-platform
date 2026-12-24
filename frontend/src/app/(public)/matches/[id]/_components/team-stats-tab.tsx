"use client";

import type { CSSProperties } from "react";
import { mapTone } from "@/components/night/map-tone";
import pf from "@/components/night/profile.module.css";
import m from "@/components/night/match.module.css";
import type { MatchDetail, PlayerStat } from "@/types/match";

interface TeamStatsTabProps {
  match: MatchDetail;
}

interface TeamAggregate {
  kills: number;
  deaths: number;
  assists: number;
  score: number;
  first_bloods: number;
  players: number;
}

function aggregateTeam(stats: PlayerStat[]): TeamAggregate {
  return stats.reduce((acc, p) => ({
    kills: acc.kills + p.kills,
    deaths: acc.deaths + p.deaths,
    assists: acc.assists + p.assists,
    score: acc.score + p.score,
    first_bloods: acc.first_bloods + p.first_bloods,
    players: acc.players + 1,
  }), { kills: 0, deaths: 0, assists: 0, score: 0, first_bloods: 0, players: 0 });
}

function StatBar({ label, t1: t1v, t2: t2v }: { label: string; t1: number; t2: number }) {
  return (
    <div className={m.sbr}>
      <div className={m.sbrLb}>
        <b>{t1v.toLocaleString()}</b>
        <span>{label}</span>
        <b>{t2v.toLocaleString()}</b>
      </div>
      <div className={m.bb} aria-hidden="true">
        <i style={{ flex: `${t1v} 1 0` }} />
        <i style={{ flex: `${t2v} 1 0` }} />
      </div>
    </div>
  );
}

export function TeamStatsTab({ match }: TeamStatsTabProps) {
  const allStats = match.games.flatMap((g) => g.player_stats);
  const t1All = allStats.filter((p) => p.team_id === match.team1?.id);
  const t2All = allStats.filter((p) => p.team_id === match.team2?.id);

  const t1 = aggregateTeam(t1All);
  const t2 = aggregateTeam(t2All);

  const t1Games = match.games.filter((g) => g.winner_id === match.team1?.id).length;
  const t2Games = match.games.filter((g) => g.winner_id === match.team2?.id).length;

  return (
    <div>
      <section className="ns-panel">
        <div className={m.cmp}>
          <div className={m.cmpT}>
            <b>{match.team1?.name}</b>
            <small>[{match.team1?.tag}]</small>
          </div>
          <div className={m.cmpC}>
            <b>{t1Games} : {t2Games}</b>
            <p>マップ</p>
          </div>
          <div className={m.cmpT} data-rt="">
            <b>{match.team2?.name}</b>
            <small>[{match.team2?.tag}]</small>
          </div>
        </div>

        <StatBar label="Total Kills" t1={t1.kills} t2={t2.kills} />
        <StatBar label="Deaths" t1={t1.deaths} t2={t2.deaths} />
        <StatBar label="Assists" t1={t1.assists} t2={t2.assists} />
        <StatBar label="First Bloods" t1={t1.first_bloods} t2={t2.first_bloods} />
        <StatBar label="Total Score" t1={t1.score} t2={t2.score} />
      </section>

      <section className="ns-panel" style={{ marginTop: 20 }}>
        <h3 className={pf.h2i} data-jp="">マップ別結果</h3>
        <div className={m.mres}>
          {match.games.map((game) => {
            const dur = game.duration_seconds
              ? `${Math.floor(game.duration_seconds / 60)}:${String(game.duration_seconds % 60).padStart(2, "0")}`
              : "—";
            return (
              <div key={game.id} style={{ "--mc": mapTone(game.map_name)[0] } as CSSProperties}>
                <b data-w={game.winner_id === match.team1?.id ? "" : undefined}>{game.team1_score}</b>
                <p>
                  {game.map_name ?? `Map ${game.game_number}`}
                  <small>{dur}</small>
                </p>
                <b data-w={game.winner_id === match.team2?.id ? "" : undefined}>{game.team2_score}</b>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
