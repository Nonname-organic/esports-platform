import s from "@/components/night/admin.module.css";
import type { MatchDetail } from "@/types/match";
import { TeamMark } from "./team-mark";

const STATUS_CONFIG = {
  scheduled: { label: "予定", tone: undefined },
  ongoing: { label: "LIVE", tone: "live" },
  completed: { label: "終了", tone: "done" },
  cancelled: { label: "中止", tone: "done" },
  forfeit: { label: "没収", tone: "warn" },
  no_show: { label: "不戦", tone: "warn" },
} as const;

interface MatchHeaderProps {
  match: MatchDetail;
}

export function MatchHeader({ match }: MatchHeaderProps) {
  const cfg = STATUS_CONFIG[match.status] ?? STATUS_CONFIG.scheduled;

  // ゲーム勝利数集計
  const team1Wins = match.games.filter((g) => g.winner_id === match.team1?.id).length;
  const team2Wins = match.games.filter((g) => g.winner_id === match.team2?.id).length;

  return (
    <section className={s.mxh}>
      {/* ステータス + フォーマット */}
      <div className={s.stl}>
        <span className={s.lvc} data-t={cfg.tone}>{cfg.label}</span>
        <span className="ns-tg" data-en>{match.format}</span>
      </div>

      {/* 対戦表示 */}
      <div className={s.vs}>
        <TeamDisplay team={match.team1} />

        {/* スコア */}
        <div className={s.sc}>
          <b>{team1Wins}<i>–</i>{team2Wins}</b>
          <small>Round {match.round_number}</small>
        </div>

        <TeamDisplay team={match.team2} right />
      </div>
    </section>
  );
}

function TeamDisplay({ team, right }: { team: MatchDetail["team1"]; right?: boolean }) {
  return (
    <div className={s.tm} data-r={right || undefined}>
      <TeamMark team={team} right={right} />
      <div>
        <b>{team?.name ?? "TBD"}</b>
        <small>[{team?.tag ?? "???"}]</small>
      </div>
    </div>
  );
}
