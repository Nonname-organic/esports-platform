import type { CSSProperties } from "react";
import { Map, Trophy } from "lucide-react";
import { formatDate, getMatchStatusLabel } from "@/lib/utils";
import { mapTone } from "@/components/night/map-tone";
import pf from "@/components/night/profile.module.css";
import m from "@/components/night/match.module.css";
import type { MatchDetail } from "@/types/match";

/**
 * 試合のOverview（マップ別結果 + 試合情報）。
 * マッチ詳細ページとブラケットの詳細パネルで同じ内容を出すために共有している。
 * 置き場所の幅で2列／1列が変わる（コンテナクエリ）。
 */
export function MatchOverviewTab({ match }: { match: MatchDetail }) {
  return (
    <div className={m.ovw}>
      <div className={m.ovwIn}>
        {match.games.length > 0 && (
          <section className="ns-panel">
            <h2 className={pf.h2i} data-jp="">
              <Map aria-hidden="true" />
              マップ別結果
            </h2>
            {match.games.map((game) => {
              const t1Win = game.winner_id === match.team1?.id;
              const t2Win = game.winner_id === match.team2?.id;
              const isOngoing = !game.winner_id && match.status === "ongoing";
              const dur = game.duration_seconds
                ? `${Math.floor(game.duration_seconds / 60)}:${String(game.duration_seconds % 60).padStart(2, "0")}`
                : null;
              const r = (win: boolean, lose: boolean) => (win ? "w" : lose ? "l" : undefined);

              return (
                <div key={game.id} className={m.mr} style={{ "--mc": mapTone(game.map_name)[0] } as CSSProperties}>
                  <span className={m.mrS} data-r={r(t1Win, t2Win)}>
                    {game.team1_score}
                    {t1Win && <Trophy aria-label="勝利" />}
                  </span>
                  <div className={m.mrM}>
                    <b>{game.map_name ?? `Map ${game.game_number}`}</b>
                    {dur && <small>{dur}</small>}
                    {isOngoing && <span className={m.og}>進行中</span>}
                  </div>
                  <span className={m.mrS} data-rt="" data-r={r(t2Win, t1Win)}>
                    {t2Win && <Trophy aria-label="勝利" />}
                    {game.team2_score}
                  </span>
                </div>
              );
            })}
          </section>
        )}

        <section className="ns-panel">
          <h2 className={pf.h2i} data-jp="">試合情報</h2>
          <dl className={m.kv6}>
            {[
              { label: "フォーマット", value: match.format },
              { label: "ラウンド", value: `Round ${match.round_number}` },
              { label: "ステータス", value: getMatchStatusLabel(match.status) },
              ...(match.scheduled_at ? [{ label: "予定時刻", value: formatDate(match.scheduled_at) }] : []),
              ...(match.started_at ? [{ label: "開始時刻", value: formatDate(match.started_at) }] : []),
              ...(match.ended_at ? [{ label: "終了時刻", value: formatDate(match.ended_at) }] : []),
            ].map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
