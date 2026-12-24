import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { formatPrize, getStatusLabel, getStatusTone } from "@/lib/utils";
import type { TournamentDetail } from "@/types/tournament";
import s from "./detail.module.css";

const FORMAT_LABEL: Record<string, string> = {
  single_elimination: "シングルエリミネーション",
  double_elimination: "ダブルエリミネーション",
  round_robin: "ラウンドロビン",
  swiss: "スイス式",
};

interface TournamentHeaderProps {
  tournament: TournamentDetail;
}

export function TournamentHeader({ tournament }: TournamentHeaderProps) {
  const fillRate = Math.min((tournament.registered_teams / tournament.max_teams) * 100, 100);
  const isFull = fillRate >= 100;

  return (
    <section className={s.dhero}>
      {/* バナー（無ければ描いた絵） */}
      {tournament.banner_url ? (
        <div className="ns-photo" style={{ "--img": `url(${JSON.stringify(tournament.banner_url)})` } as React.CSSProperties} />
      ) : (
        <div className="ns-art" />
      )}
      <div className={s.shade} />
      <div className="ns-beam ns-beam-1" />
      <div className="ns-grain" />

      <div className={`ns-pad ${s.dheroIn}`}>
        {/* パンくずリスト */}
        <nav aria-label="パンくずリスト" className={s.crumb}>
          <Link href="/tournaments">大会一覧</Link>
          <ChevronRight aria-hidden />
          <span aria-current="page">{tournament.name}</span>
        </nav>

        <div className={s.bottom}>
          <div className={s.text}>
            <div className={s.tags}>
              <span className="ns-chip" data-game="">{tournament.game}</span>
              <span className="ns-badge" data-tone={getStatusTone(tournament.status)}>
                {getStatusLabel(tournament.status)}
              </span>
              <span className="ns-chip">{FORMAT_LABEL[tournament.format] ?? tournament.format}</span>
            </div>
            <h1>{tournament.name}</h1>
            {tournament.description && <p className={s.desc}>{tournament.description}</p>}

            {/* 参加状況バー */}
            <div className={s.teams}>
              <div>
                <span>参加チーム</span>
                <span>
                  <b data-full={isFull ? "" : undefined}>{tournament.registered_teams}</b> / {tournament.max_teams}
                </span>
              </div>
              <div className="ns-bar" data-full={isFull ? "" : undefined}>
                <i style={{ width: `${fillRate}%` }} />
              </div>
            </div>
          </div>

          {/* 賞金 */}
          {tournament.prize_pool != null && tournament.prize_pool > 0 && (
            <div className={s.pool}>
              <p>PRIZE POOL</p>
              <b>{formatPrize(tournament.prize_pool)}</b>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
