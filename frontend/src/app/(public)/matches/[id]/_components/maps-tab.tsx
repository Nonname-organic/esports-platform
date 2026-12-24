import type { CSSProperties } from "react";
import { Map } from "lucide-react";
import { mapTone } from "@/components/night/map-tone";
import m from "@/components/night/match.module.css";
import type { MatchDetail, MatchGame, PlayerStat } from "@/types/match";

interface MapsTabProps {
  match: MatchDetail;
}

export function MapsTab({ match }: MapsTabProps) {
  if (match.games.length === 0) {
    return (
      <div className="ns-empty">
        <Map aria-hidden="true" />
        <p>マップデータがまだありません</p>
      </div>
    );
  }

  return (
    <div>
      {match.games.map((game) => (
        <GameDetail key={game.id} game={game} match={match} />
      ))}
    </div>
  );
}

function GameDetail({ game, match }: { game: MatchGame; match: MatchDetail }) {
  const t1Players = game.player_stats.filter((p) => p.team_id === match.team1?.id);
  const t2Players = game.player_stats.filter((p) => p.team_id === match.team2?.id);
  const t1Win = game.winner_id === match.team1?.id;
  const t2Win = game.winner_id === match.team2?.id;
  const dur = game.duration_seconds
    ? `${Math.floor(game.duration_seconds / 60)}:${String(game.duration_seconds % 60).padStart(2, "0")}`
    : "進行中";
  const r = (win: boolean, lose: boolean) => (win ? "w" : lose ? "l" : undefined);

  return (
    <article className={m.gd} style={{ "--mc": mapTone(game.map_name)[0] } as CSSProperties}>
      <div className={m.gh}>
        <b>{game.map_name ?? `Map ${game.game_number}`}</b>
        <span>Game {game.game_number}</span>
        <time>{dur}</time>
      </div>

      <div className={m.gs}>
        <b data-r={r(t1Win, t2Win)}>{game.team1_score}</b>
        <span className={m.gsT}>{match.team1?.tag}</span>
        <span aria-hidden="true" style={{ color: "var(--faint)" }}>—</span>
        <span className={m.gsT}>{match.team2?.tag}</span>
        <b data-r={r(t2Win, t1Win)}>{game.team2_score}</b>
      </div>

      {game.player_stats.length > 0 && (
        <div className={m.pt}>
          <PlayerStatsTable players={t1Players} teamName={match.team1?.name ?? "Team 1"} isWin={t1Win} />
          <PlayerStatsTable players={t2Players} teamName={match.team2?.name ?? "Team 2"} isWin={t2Win} />
        </div>
      )}
    </article>
  );
}

function PlayerStatsTable({ players, teamName, isWin }: {
  players: PlayerStat[]; teamName: string; isWin: boolean;
}) {
  const sorted = [...players].sort((a, b) => b.score - a.score);

  return (
    <div className={m.pst}>
      <h4>
        {teamName}
        {isWin && <em>WIN</em>}
      </h4>
      <table className="ns-tbl">
        <thead>
          <tr>
            <th>プレイヤー</th>
            <th data-r="">K</th>
            <th data-r="">D</th>
            <th data-r="">A</th>
            <th data-r="">KDA</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((p) => (
            <tr key={p.player_id}>
              <td>
                {p.agent && <span className={m.ag3}>{p.agent}</span>}
                <b style={{ fontSize: 13.5 }}>{p.player_name}</b>
              </td>
              <td data-r="" data-n="">{p.kills}</td>
              <td data-r="" data-n="">{p.deaths}</td>
              <td data-r="" data-n="">{p.assists}</td>
              <td data-r="" data-n="">{((p.kills + p.assists) / Math.max(p.deaths, 1)).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
