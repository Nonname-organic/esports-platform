import { Radio, Clock, Calendar, ExternalLink } from "lucide-react";
import { formatDate } from "@/lib/utils";
import m from "@/components/night/match.module.css";
import type { MatchDetail } from "@/types/match";

const STATUS_LABEL = {
  scheduled: "試合予定",
  ongoing: "LIVE",
  completed: "終了",
  cancelled: "中止",
  forfeit: "没収試合",
  no_show: "不戦敗",
} as const;

interface MatchHeroProps {
  match: MatchDetail;
  team1Wins: number;
  team2Wins: number;
}

export function MatchHero({ match, team1Wins, team2Wins }: MatchHeroProps) {
  const isCompleted = match.status === "completed";
  const winnerTeam = isCompleted && match.winner_id
    ? match.winner_id === match.team1?.id ? match.team1 : match.team2
    : null;
  // 勝者が決まった後は負けた側の数字を沈める（決まる前は両方とも明るく）
  const tone = (isWinner: boolean) => (winnerTeam && !isWinner ? { "data-l": "" } : { "data-w": "" });

  return (
    <section className={`ns-panel ${m.mh}`} data-glass="" aria-label="対戦カード">
      <div className={m.mhTop}>
        <span className={m.st2} data-s={match.status}>
          {match.status === "ongoing" && <i />}
          {STATUS_LABEL[match.status] ?? STATUS_LABEL.scheduled}
        </span>
        <span className="ns-tg" data-en="">{match.format}</span>
        {match.scheduled_at && !isCompleted && (
          <span className={m.meta2}>
            <Calendar aria-hidden="true" />
            {formatDate(match.scheduled_at)}
          </span>
        )}
        {match.started_at && isCompleted && match.ended_at && (
          <span className={m.meta2}>
            <Clock aria-hidden="true" />
            {Math.round((new Date(match.ended_at).getTime() - new Date(match.started_at).getTime()) / 60000)} 分
          </span>
        )}
      </div>

      <div className={m.vs}>
        <TeamDisplay team={match.team1} isWinner={!!winnerTeam && winnerTeam.id === match.team1?.id} />

        <div className={m.score}>
          <div className={m.n2}>
            <span {...tone(winnerTeam?.id === match.team1?.id)}>{team1Wins}</span>
            <span>:</span>
            <span {...tone(winnerTeam?.id === match.team2?.id)}>{team2Wins}</span>
          </div>
          {match.status === "ongoing" && (
            <p className={m.lv}><Radio aria-hidden="true" />LIVE</p>
          )}
          {isCompleted && winnerTeam && (
            <p className={m.wn}>🏆 {winnerTeam.name} 勝利</p>
          )}
        </div>

        <TeamDisplay team={match.team2} isWinner={!!winnerTeam && winnerTeam.id === match.team2?.id} right />
      </div>

      {(match.stream_url || match.vod_url) && (
        <div className={m.strm}>
          {match.stream_url && (
            <a href={match.stream_url} target="_blank" rel="noopener noreferrer" data-live="">
              <Radio aria-hidden="true" />
              LIVE配信
            </a>
          )}
          {match.vod_url && (
            <a href={match.vod_url} target="_blank" rel="noopener noreferrer">
              <ExternalLink aria-hidden="true" />
              VOD
            </a>
          )}
        </div>
      )}
    </section>
  );
}

function TeamDisplay({ team, isWinner, right }: { team: MatchDetail["team1"]; isWinner: boolean; right?: boolean }) {
  return (
    <div className={m.tm} data-rt={right ? "" : undefined}>
      <span className={m.tl2} data-win={isWinner ? "" : undefined}>
        {team?.logo_url ? (
          <img src={team.logo_url} alt={team.name} />
        ) : (
          (team?.tag ?? team?.name ?? "TBD").slice(0, 3).toUpperCase()
        )}
      </span>
      <div>
        <b>{team?.name ?? "TBD"}</b>
        <small>[{team?.tag ?? "???"}]</small>
      </div>
    </div>
  );
}
