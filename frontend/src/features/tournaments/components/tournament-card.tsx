import Link from "next/link";
import { Calendar, Clock, Users, Trophy } from "lucide-react";
import { cn, formatPrize, getStatusLabel, getStatusTone } from "@/lib/utils";
import type { TournamentSummary } from "@/types/tournament";
import s from "./tournament-card.module.css";

function fmtShort(iso: string | null): string {
  if (!iso) return "未定";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "未定";
  return d.toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" });
}
function period(a: string | null, b: string | null): string {
  if (!a && !b) return "未定";
  return `${fmtShort(a)} 〜 ${fmtShort(b)}`;
}

interface TournamentCardProps {
  tournament: TournamentSummary;
  className?: string;
}

export function TournamentCard({ tournament, className }: TournamentCardProps) {
  const fillRate = Math.min((tournament.registered_teams / tournament.max_teams) * 100, 100);
  const isFull = tournament.registered_teams >= tournament.max_teams;
  const isOpen = tournament.status === "registration_open";

  return (
    <Link
      href={`/tournaments/${tournament.id}`}
      className={cn(s.tc, className)}
      data-done={tournament.status === "completed" ? "" : undefined}
    >
      {/* バナー（無ければ描いた絵） */}
      <div className={s.media}>
        {tournament.banner_url ? (
          <div className="ns-photo" style={{ "--img": `url(${JSON.stringify(tournament.banner_url)})` } as React.CSSProperties} />
        ) : (
          <>
            <div className="ns-art" />
            <Trophy className={s.mark} aria-hidden />
          </>
        )}
        <div className={s.shade} />
        <div className={s.top}>
          <span className="ns-chip" data-game="">{tournament.game}</span>
          <span className="ns-badge" data-tone={getStatusTone(tournament.status)}>
            {getStatusLabel(tournament.status)}
          </span>
        </div>
        <h3>{tournament.name}</h3>
      </div>

      <div className={s.body}>
        <dl className={s.rows}>
          {/* 申込受付期間（参加できるか一目で分かるよう、受付中は色を変える） */}
          <div>
            <dt><Clock aria-hidden />受付</dt>
            <dd data-open={isOpen ? "" : undefined}>
              {period(tournament.registration_start_at, tournament.registration_end_at)}
              {isOpen && <span className={s.rchip}>受付中</span>}
            </dd>
          </div>
          <div>
            <dt><Calendar aria-hidden />開催</dt>
            <dd>{period(tournament.start_at, tournament.end_at)}</dd>
          </div>
        </dl>

        <div className={s.foot}>
          <span className={s.teams}>
            <Users aria-hidden />
            <b data-full={isFull ? "" : undefined}>{tournament.registered_teams}</b>/ {tournament.max_teams} チーム
          </span>
          {tournament.prize_pool != null && tournament.prize_pool > 0 && (
            <span className={s.prize}>{formatPrize(tournament.prize_pool)}</span>
          )}
        </div>

        {/* 参加状況バー */}
        <div
          className="ns-bar"
          data-full={isFull ? "" : undefined}
          role="progressbar"
          aria-label="参加チーム数"
          aria-valuenow={tournament.registered_teams}
          aria-valuemax={tournament.max_teams}
        >
          <i style={{ width: `${fillRate}%` }} />
        </div>
      </div>
    </Link>
  );
}
