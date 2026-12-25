import { Trophy, Star, Users, Swords } from "lucide-react";
import pf from "@/components/night/profile.module.css";
import m from "@/components/night/match.module.css";
import type { MatchDetail, PlayerStat } from "@/types/match";

interface MatchResultProps {
  match: MatchDetail;
}

interface AggregatedStat {
  player_id: string;
  player_name: string;
  team_id: string;
  kills: number;
  deaths: number;
  assists: number;
  score: number;
  first_bloods: number;
  games: number;
  agent: string | null;
  kda: number;
}

function getAggregatedStats(match: MatchDetail): AggregatedStat[] {
  const map = new Map<string, AggregatedStat>();
  for (const game of match.games) {
    for (const p of game.player_stats) {
      const ex = map.get(p.player_id);
      if (ex) {
        ex.kills += p.kills;
        ex.deaths += p.deaths;
        ex.assists += p.assists;
        ex.score += p.score;
        ex.first_bloods += p.first_bloods;
        ex.games += 1;
      } else {
        map.set(p.player_id, { ...p, games: 1, kda: 0 });
      }
    }
  }
  return Array.from(map.values()).map((p) => ({
    ...p,
    kda: (p.kills + p.assists) / Math.max(p.deaths, 1),
  }));
}

export function MatchResult({ match }: MatchResultProps) {
  if (match.status !== "completed") return null;

  const allStats = getAggregatedStats(match);
  // MVP: 勝利チームで最高KDA
  const winnerStats = allStats.filter((p) => p.team_id === match.winner_id);
  const mvp = winnerStats.sort((a, b) => b.kda - a.kda)[0];

  // チームスタッツ集計
  const t1Stats = allStats.filter((p) => p.team_id === match.team1?.id);
  const t2Stats = allStats.filter((p) => p.team_id === match.team2?.id);
  const sum = (arr: AggregatedStat[], key: keyof AggregatedStat) =>
    arr.reduce((s, p) => s + (p[key] as number), 0);

  const t1Wins = match.games.filter((g) => g.winner_id === match.team1?.id).length;
  const t2Wins = match.games.filter((g) => g.winner_id === match.team2?.id).length;

  const t1Won = match.winner_id === match.team1?.id;
  const t2Won = match.winner_id === match.team2?.id;
  const tone = (won: boolean) => (won ? { "data-w": "" } : { "data-l": "" });

  return (
    <div className={m.rsg} data-nomvp={mvp ? undefined : ""}>
      {mvp && (
        <section className={`ns-panel ${m.mvp}`} aria-label="MVP">
          <p className={m.mvpH}><Star aria-hidden="true" />MVP</p>
          <div className={m.bd2}>
            <span className={m.tro}><Trophy aria-hidden="true" /></span>
            <div>
              <p className={m.nm3}>{mvp.player_name}</p>
              {mvp.agent && <p className={m.agx}>{mvp.agent}</p>}
            </div>
          </div>
          <div className={m.kd}>
            <span>{mvp.kills}K</span>
            <span>{mvp.deaths}D</span>
            <span>{mvp.assists}A</span>
            <span>{mvp.kda.toFixed(2)} KDA</span>
          </div>
          <div className={m.big} aria-hidden="true">
            <p>{mvp.kda.toFixed(2)}</p>
            <p>KDA</p>
          </div>
        </section>
      )}

      <section className="ns-panel">
        <h2 className={pf.h2i} data-jp="">
          <Swords aria-hidden="true" />
          マッチサマリー
        </h2>
        <div className={m.fsc}>
          <span>{match.team1?.name ?? "Team 1"}{t1Won && " 🏆"}</span>
          <div>
            <b>{t1Wins} : {t2Wins}</b>
            <small>{match.format}</small>
          </div>
          <span data-rt="">{t2Won && "🏆 "}{match.team2?.name ?? "Team 2"}</span>
        </div>
        <div className={m.gsum}>
          {match.games.map((game) => (
            <div key={game.id}>
              <span {...tone(game.winner_id === match.team1?.id)}>{game.team1_score}</span>
              <span className={m.gsumMid}>{game.map_name ?? `Map ${game.game_number}`}</span>
              <span {...tone(game.winner_id === match.team2?.id)}>{game.team2_score}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="ns-panel">
        <h2 className={pf.h2i} data-jp="">
          <Users aria-hidden="true" />
          チームスタッツ比較
        </h2>
        <div className={m.tsc}>
          {[
            { label: "Total Kills", t1: sum(t1Stats, "kills"), t2: sum(t2Stats, "kills") },
            { label: "Total Deaths", t1: sum(t1Stats, "deaths"), t2: sum(t2Stats, "deaths") },
            { label: "Total Assists", t1: sum(t1Stats, "assists"), t2: sum(t2Stats, "assists") },
            { label: "First Bloods", t1: sum(t1Stats, "first_bloods"), t2: sum(t2Stats, "first_bloods") },
          ].map(({ label, t1, t2 }) => (
            <div key={label} className={m.tscRow}>
              <div className={m.tscLb}>
                <b>{t1}</b>
                <span>{label}</span>
                <b>{t2}</b>
              </div>
              <div className={m.tscBb} aria-hidden="true">
                <i style={{ flex: `${t1} 1 0` }} />
                <i style={{ flex: `${t2} 1 0` }} />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
