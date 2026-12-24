import { Calendar, Users, FileText, ChevronRight, MessageCircle } from "lucide-react";
import { formatDate, formatDay, formatTime } from "@/lib/utils";
import type { TournamentDetail } from "@/types/tournament";
import { TIER_OPTIONS } from "@/types/tournament-create";
import { TournamentImmersion } from "@/components/tournament-live/tournament-immersion";
import { CheckInButton } from "./check-in-button";
import { EntryPanel } from "./entry-panel";
import s from "./detail.module.css";

const FORMAT_LABEL: Record<string, string> = {
  single_elimination: "シングルエリミネーション",
  double_elimination: "ダブルエリミネーション",
  round_robin: "ラウンドロビン",
  swiss: "スイス式",
};

const BANPICK_LABEL: Record<string, string> = {
  none: "なし",
  team_veto: "チームVeto（交互）",
  organizer_pick: "主催者指定",
  blind_pick: "ブラインドピック",
};

const OVERTIME_LABEL: Record<string, string> = {
  sudden_death: "サドンデス",
  best_of_3: "ベスト・オブ・3",
  unlimited: "無制限",
};

const CURRENCY_SYMBOL: Record<string, string> = { JPY: "¥", USD: "$", EUR: "€" };

function formatPrizeAmount(p: { amount?: number; currency?: string }): string {
  const sym = CURRENCY_SYMBOL[p.currency ?? "JPY"] ?? "";
  return `${sym}${(p.amount ?? 0).toLocaleString()}`;
}

interface OverviewTabProps {
  tournament: TournamentDetail;
}

export function OverviewTab({ tournament }: OverviewTabProps) {
  const SCHEDULE = [
    { label: "参加受付開始", value: tournament.registration_start_at },
    { label: "参加受付終了", value: tournament.registration_end_at },
    ...(tournament.require_check_in
      ? [{ label: "チェックイン開始", value: tournament.check_in_start_at }]
      : []),
    { label: "大会開始", value: tournament.start_at },
    { label: "大会終了", value: tournament.end_at },
  ];

  const fillRate = Math.min((tournament.registered_teams / tournament.max_teams) * 100, 100);
  const formatFacts = [
    { label: "形式", value: FORMAT_LABEL[tournament.format] ?? tournament.format },
    { label: "最大チーム数", value: `${tournament.max_teams} チーム` },
    { label: "チェックイン", value: tournament.require_check_in ? "あり" : "なし" },
  ];

  return (
    <div className={s.ov}>
      {/* メインコンテンツ */}
      <div>
        {/* 没入型ライブ Widget（ADR-0017 / Live=Read Model・WS差し替え可） */}
        <TournamentImmersion tournamentId={String(tournament.id)} status={tournament.status} />

        {/* 概要 */}
        {tournament.description && (
          <section className={s.sec}>
            <p className="ns-eyebrow">ABOUT</p>
            <h2>大会概要</h2>
            <p className={s.body}>{tournament.description}</p>
          </section>
        )}

        {/* 添付ファイル */}
        {tournament.attachments && tournament.attachments.length > 0 && (
          <section className={s.sec}>
            <p className="ns-eyebrow">FILES</p>
            <h2>添付ファイル</h2>
            <ul className={s.files}>
              {tournament.attachments.map((f) => (
                <li key={f.key}>
                  <a href={f.url} target="_blank" rel="noopener noreferrer">
                    <span className={s.fi}><FileText aria-hidden /></span>
                    <span>{f.name}</span>
                    <ChevronRight className={s.go} aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* スケジュール（大会開始を強調） */}
        <section className={s.sec}>
          <p className="ns-eyebrow">SCHEDULE</p>
          <h2>スケジュール</h2>
          <ol className={s.tl} style={{ "--n": SCHEDULE.length } as React.CSSProperties}>
            {SCHEDULE.map(({ label, value }) => (
              <li key={label} data-key={label === "大会開始" ? "" : undefined}>
                <i aria-hidden />
                <p className={s.tlL}>{label}</p>
                <p className={s.tlD}>{formatDay(value)}</p>
                {value && <p className={s.tlT}>{formatTime(value)}</p>}
              </li>
            ))}
          </ol>
        </section>

        {/* 大会形式 */}
        <section className={s.sec}>
          <p className="ns-eyebrow">FORMAT</p>
          <h2>大会形式</h2>
          <dl className={s.facts} style={{ "--n": formatFacts.length } as React.CSSProperties}>
            {formatFacts.map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* レギュレーション（rules を人間可読に整形。生JSONは表示しない） */}
        {(() => {
          const r = (tournament.rules ?? {}) as Record<string, any>;
          const gs = (r.game_settings ?? {}) as Record<string, any>;
          const mapPool: string[] = Array.isArray(gs.map_pool) ? gs.map_pool : [];
          const prizes: Array<{ rank_position?: number; amount?: number; currency?: string }> =
            Array.isArray(r.prizes) ? r.prizes : [];
          const prizeItems: Array<{ target?: string; content?: string }> =
            Array.isArray(r.prize_items) ? r.prize_items.filter((p: { content?: string } | null) => p?.content) : [];
          const contact = (r.contact ?? {}) as Record<string, any>;
          const discordInvite: string | undefined =
            (r.discord && typeof r.discord.invite_url === "string" && r.discord.invite_url) || undefined;

          const regItems: Array<{ label: string; value: string }> = [];
          if (r.bo_format) regItems.push({ label: "試合形式", value: String(r.bo_format) });
          if (gs.server) regItems.push({ label: "サーバー", value: String(gs.server) });
          if (gs.ban_pick_format)
            regItems.push({ label: "Ban/Pick", value: BANPICK_LABEL[gs.ban_pick_format] ?? gs.ban_pick_format });
          if (gs.overtime_rule)
            regItems.push({ label: "オーバータイム", value: OVERTIME_LABEL[gs.overtime_rule] ?? gs.overtime_rule });
          if (r.tier) regItems.push({ label: "ティア", value: TIER_OPTIONS.find((o) => o.value === r.tier)?.label ?? String(r.tier) });

          const hasContent =
            regItems.length > 0 || mapPool.length > 0 || prizes.length > 0 || prizeItems.length > 0 ||
            discordInvite || contact.twitter || contact.discord;
          if (!hasContent) return null;

          return (
            <section className={s.sec}>
              <p className="ns-eyebrow">REGULATION</p>
              <h2>レギュレーション</h2>

              {regItems.length > 0 && (
                <dl className={s.facts} style={{ "--n": regItems.length } as React.CSSProperties}>
                  {regItems.map(({ label, value }) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              )}

              {mapPool.length > 0 && (
                <>
                  <p className={s.subh}>マッププール</p>
                  <ul className={s.maps}>
                    {mapPool.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </>
              )}

              {prizes.length > 0 && (
                <>
                  <p className={s.subh}>賞金</p>
                  <div className={s.prizes}>
                    {prizes.map((p, i) => (
                      <div key={i} className={s.pz} data-rank={p.rank_position ?? i + 1}>
                        <p>{p.rank_position ?? i + 1}位</p>
                        <p>{formatPrizeAmount(p)}</p>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {prizeItems.length > 0 && (
                <>
                  <p className={s.subh}>景品・副賞</p>
                  <ul className={s.items}>
                    {prizeItems.map((p, i) => (
                      <li key={i}>
                        {p.target && <span>{p.target}</span>}
                        <b>{p.content}</b>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {(discordInvite || contact.twitter || contact.discord) && (
                <>
                  <p className={s.subh}>参加・連絡先</p>
                  <div className={s.contact}>
                    {discordInvite && (
                      <a href={discordInvite} target="_blank" rel="noopener noreferrer" className={s.dc}>
                        <MessageCircle aria-hidden />
                        Discordに参加
                      </a>
                    )}
                    {contact.twitter && (
                      <a href={`https://twitter.com/${String(contact.twitter).replace(/^@/, "")}`} target="_blank" rel="noopener noreferrer" className={s.xh}>
                        @{String(contact.twitter).replace(/^@/, "")}
                      </a>
                    )}
                    {contact.discord && <span>Discord: {String(contact.discord)}</span>}
                  </div>
                </>
              )}
            </section>
          );
        })()}
      </div>

      {/* サイドバー */}
      <aside className={s.side} aria-label="エントリーと大会情報">
        {/* エントリー（申請と当落の確認） */}
        <EntryPanel tournament={tournament} />

        {/* 参加状況カード */}
        <div className={`ns-card ${s.card}`}>
          <h3>
            <Users aria-hidden />
            参加状況
          </h3>
          <div className={s.big}>
            <b>{tournament.registered_teams}</b>
            <span>/ {tournament.max_teams}</span>
            <small>チーム</small>
          </div>
          <div className="ns-bar" data-full={fillRate >= 100 ? "" : undefined}>
            <i style={{ width: `${fillRate}%` }} />
          </div>
          <p className={s.left}>
            残り {Math.max(tournament.max_teams - tournament.registered_teams, 0)} 枠
          </p>
        </div>

        {/* 開催日程（開始・終了を大きく見やすく） */}
        <div className={`ns-card ${s.card}`}>
          <h3>
            <Calendar aria-hidden />
            開催日程
          </h3>
          <dl className={s.when}>
            <div>
              <dt>大会開始</dt>
              <dd>{tournament.start_at ? formatDate(tournament.start_at) : "未定"}</dd>
            </div>
            <div>
              <dt>大会終了</dt>
              <dd>{tournament.end_at ? formatDate(tournament.end_at) : "未定"}</dd>
            </div>
          </dl>
        </div>

        {/* チェックイン（要チェックイン大会のみ・ログイン済み登録チームに表示） */}
        {tournament.require_check_in && <CheckInButton tournamentId={String(tournament.id)} />}

        {/* 作成日 */}
        <div className={`ns-card ${s.card}`}>
          <h3 data-small="">その他</h3>
          <dl className={s.kv}>
            <div>
              <dt>作成日</dt>
              <dd>{formatDate(tournament.created_at)}</dd>
            </div>
            <div>
              <dt>更新日</dt>
              <dd>{formatDate(tournament.updated_at)}</dd>
            </div>
          </dl>
        </div>
      </aside>
    </div>
  );
}
