"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { SELECTABLE_GAMES } from "@/types/tournament";
import Link from "next/link";
import { Trophy, Crown, Loader2, Medal, Star, User, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { useGlobalRankings, usePlayerRankings } from "@/features/rankings/hooks/use-rankings";
import type { LeaderboardEntry, PlayerLeaderboardEntry, SeasonScope } from "@/features/rankings/api/ranking-api";
import { RankBadge } from "@/components/rank-badge";
import { AnimatedNumber } from "@/components/live/animated-number";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import { PlayerMedal, TeamCrest, playerColor, teamColor } from "@/components/night/crest";
import h from "@/components/night/stage-hero.module.css";
import s from "./rankings.module.css";

// 選択可能タイトルは SELECTABLE_GAMES に一元化（現在は VALORANT のみ）
const GAMES = SELECTABLE_GAMES.map((g) => g.value);
// 上位 10 まで。1〜3 位を表彰台で大きく、4〜10 位を下の表に出す
const LIMIT = 10;

/** チームとプレイヤーを 1 画面に横並びで出す（狭い画面では縦に並ぶ） */
export function RankingsClient() {
  const [game, setGame] = useState<string | undefined>(undefined);
  const [season, setSeason] = useState<SeasonScope>("all");

  const team = useGlobalRankings({ game, season, limit: LIMIT });
  const player = usePlayerRankings({ game, season, limit: LIMIT });
  const teams = team.data ?? [];
  const players = player.data ?? [];

  return (
    <>
      <Hero team={teams[0]} player={players[0]} />
      <div className={cn("ns-wrap", s.wide)}>
        <div className={cn("ns-panel", s.ctl)} data-glass>
          <Segmented label="期間" value={season} onChange={(v) => setSeason(v as SeasonScope)} options={[["all", "全期間"], ["current", "今季"], ["previous", "前季"]]} />
          <div className={cn("ns-pills", s.games)} role="group" aria-label="ゲーム">
            <button type="button" className="ns-pill" data-en aria-pressed={!game} onClick={() => setGame(undefined)}>All Games</button>
            {GAMES.map((g) => (
              <button key={g} type="button" className="ns-pill" data-en aria-pressed={game === g} onClick={() => setGame(g)}>{g}</button>
            ))}
          </div>
        </div>

        {team.isLoading || player.isLoading ? (
          <div className="flex items-center justify-center py-24"><Loader2 className="h-8 w-8 animate-spin text-brand-400" /></div>
        ) : teams.length === 0 && players.length === 0 ? (
          <Empty />
        ) : (
          <div className={s.duo}>
            <TeamColumn rows={teams} />
            <PlayerColumn rows={players} />
          </div>
        )}
      </div>
    </>
  );
}

// ── 上の帯（統計分析・大会一覧・スカウトと同じ帯。1 位の名前を明朝の一文に入れ、右に 1 位の紋章とメダル） ──
function Hero({ team, player }: { team?: LeaderboardEntry; player?: PlayerLeaderboardEntry }) {
  const lines: ReactNode[] = [];
  if (team) lines.push(<span key="t" className={h.nb}>チームの頂点は、<em>{team.team_name}</em>。</span>);
  if (player) lines.push(<span key="p" className={h.nb}>個人の頂点は、<em>{player.in_game_name}</em>。</span>);
  const cover = player ? playerColor(player.player_id) : undefined;
  return (
    <PageHero
      frame="wrap"
      className={cn(h.hero, s.hero)}
      img={PHOTO.arena}
      imgPos="0% 35%"
      eyebrow={<>COMPETITIVE RANKINGS<i aria-hidden /><span>チーム · プレイヤー</span></>}
      title={lines.length ? lines.flatMap((l, i) => (i ? [<br key={`b${i}`} />, l] : [l])) : "ランキング"}
      titleClassName={cn(h.head, lines.length > 0 && s.head)}
    >
      <p className={h.lead}>大会成績から算出した実力ランキング。<span className={h.nb}>頂点を目指せ。</span></p>
      <p className={cn(h.vert, s.vert)} aria-hidden>順位表<small>RANKINGS</small></p>
      {(team || player) && (
        <div className={s.cover} style={{ "--tc": team ? teamColor(team.team_id) : cover, "--pc": cover } as CSSProperties} aria-hidden>
          <div className={s.rays} />
          {team && <TeamCrest teamId={team.team_id} tag={team.team_tag} logo={team.team_logo_url} className={s.cvMark} />}
          {player && <PlayerMedal playerId={player.player_id} name={player.in_game_name} tierColor={player.tier_color} className={team ? s.cvMedal : s.cvMark} />}
        </div>
      )}
    </PageHero>
  );
}

// ── 列（チーム / プレイヤー） ──────────────────────────────────────────────────
type Item = {
  key: string; href: string; rank: number; change?: number | null; name: string; tag?: string; color: string;
  tier: { key: string; label: string; color: string }; progress: number; rp: number; mark: ReactNode;
  /** 表彰台の 2 つのマス（優勝・勝率 / MVP・変動） */
  stats: [string, ReactNode][];
  /** 表の右端の列 */
  cells: ReactNode;
};

function TeamColumn({ rows }: { rows: LeaderboardEntry[] }) {
  const items = rows.map((e): Item => {
    const wr = Math.round(e.win_rate * 100);
    return {
      key: e.team_id, href: `/teams/${e.team_id}`, rank: e.rank, change: e.rank_change, name: e.team_name, tag: e.team_tag,
      color: teamColor(e.team_id), tier: tierOf(e), progress: e.progress, rp: e.rp,
      mark: <TeamCrest teamId={e.team_id} tag={e.team_tag} logo={e.team_logo_url} className={s.mk} />,
      stats: [["優勝", e.championships], ["勝率", `${wr}%`]],
      cells: (
        <>
          <span className={s.m} data-zero={e.championships === 0 || undefined}><Trophy aria-hidden />{e.championships}</span>
          <span className={s.wr}><b>{wr}%</b><i><span style={{ width: `${wr}%` }} /></i></span>
        </>
      ),
    };
  });
  return <Column kind="team" items={items} />;
}

function PlayerColumn({ rows }: { rows: PlayerLeaderboardEntry[] }) {
  const items = rows.map((e): Item => ({
    key: e.player_id, href: `/players/${e.player_id}`, rank: e.rank, change: e.rank_change, name: e.in_game_name,
    color: playerColor(e.player_id), tier: tierOf(e), progress: e.progress, rp: e.rp,
    mark: <PlayerMedal playerId={e.player_id} name={e.in_game_name} tierColor={e.tier_color} className={s.mk} />,
    stats: [["MVP", e.mvps], ["変動", <RankChange key="change" change={e.rank_change} empty="−" />]],
    cells: <span className={s.m} data-zero={e.mvps === 0 || undefined}><Star aria-hidden />{e.mvps}</span>,
  }));
  return <Column kind="player" items={items} />;
}

function Column({ kind, items }: { kind: "team" | "player"; items: Item[] }) {
  const team = kind === "team";
  const podium = items.length >= 3;
  const list = podium ? items.slice(3) : items;
  const max = items[0]?.rp || 1;
  const Icon = team ? Users : User;
  return (
    <section className={s.col} data-k={kind} aria-label={team ? "チームのランキング" : "プレイヤーのランキング"}>
      <header className={s.colh}>
        <span className={s.ci}><Icon aria-hidden /></span>
        <div>
          <h2>{team ? "チーム" : "プレイヤー"}</h2>
          <small>{team ? "TEAM RANKING" : "PLAYER RANKING"}</small>
        </div>
        {items.length > 0 && <span className={s.cnt}>上位<b>{items.length}</b>{team ? "チーム" : "人"}</span>}
      </header>

      {items.length === 0 ? (
        <p className={s.none}>まだランキングデータがありません。</p>
      ) : (
        <>
          {podium && (
            <div className={s.podium}>
              {[items[1], items[0], items[2]].map((e, i) => <Podium key={e.key} e={e} place={([2, 1, 3] as const)[i]} />)}
            </div>
          )}
          {list.length > 0 && (
            <>
              <div className={s.bh} aria-hidden>
                <span>順位</span><span>{team ? "チーム" : "プレイヤー"}</span><span className={s.r}>RP</span>
                {team ? <><span className={s.r}>優勝</span><span className={s.r}>勝率</span></> : <span className={s.r}>MVP</span>}
              </div>
              <ul className={s.rows}>
                {list.map((e) => (
                  <li key={e.key}>
                    <Link href={e.href} className={s.br} style={{ "--tc": e.color } as CSSProperties}>
                      <span className={s.rk}><b>{e.rank}</b><RankChange change={e.change} /></span>
                      <span className={s.tm}>
                        {e.mark}
                        <span className="min-w-0">
                          <b>{e.name}</b>
                          <span className={s.l2}>{e.tag && <span className={s.tagc}>{e.tag}</span>}<RankBadge variant="compact" tierKey={e.tier.key} label={e.tier.label} color={e.tier.color} /></span>
                        </span>
                      </span>
                      <span className={s.rpc}><b><AnimatedNumber value={e.rp} durationMs={900} /></b><i><span style={{ width: `${((e.rp / max) * 100).toFixed(1)}%` }} /></i></span>
                      {e.cells}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}

/** place は並べる位置（真ん中が高い）。数字は同順位があるので rank を出す */
function Podium({ e, place }: { e: Item; place: 1 | 2 | 3 }) {
  const Icon = e.rank === 1 ? Crown : Medal;
  return (
    <Link href={e.href} className={s.pd} data-place={place} style={{ "--tc": e.color, "--t": e.tier.color } as CSSProperties}>
      <span className={s.pl}>{e.rank}<small>{["ST", "ND", "RD"][e.rank - 1]}</small></span>
      <Icon className={s.pi} aria-hidden />
      {e.mark}
      <p className={s.nm}>{e.name}</p>
      <div className={s.sub}>
        {e.tag && <span className={s.tagc}>{e.tag}</span>}
        <RankBadge variant="compact" tierKey={e.tier.key} label={e.tier.label} color={e.tier.color} />
      </div>
      <p className={s.rp}><AnimatedNumber value={e.rp} durationMs={1100} /><small>RP</small></p>
      <span className={s.tb} title="次の Tier まで"><i style={{ width: `${Math.round(Math.max(0, Math.min(1, e.progress)) * 100)}%` }} /></span>
      <dl className={s.sts}>
        {e.stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
    </Link>
  );
}

// ── 共通 ─────────────────────────────────────────────────────────────────────
function tierOf(e: { tier_key: string; tier_label: string; tier_color: string }) {
  return { key: e.tier_key, label: e.tier_label, color: e.tier_color };
}

/** 前回比の順位変動（▲上昇 / ▼下降 / −変動なし / 未取得は非表示、empty を渡せばそれを出す） */
function RankChange({ change, empty }: { change?: number | null; empty?: string }) {
  if (change == null) return empty ? <span className={s.ch} data-dir="same">{empty}</span> : null;
  if (change === 0) return <span className={s.ch} data-dir="same">−</span>;
  const up = change > 0;
  return <span className={s.ch} data-dir={up ? "up" : "down"}>{up ? "▲" : "▼"}{Math.abs(change)}</span>;
}

function Empty() {
  return (
    <div className="pb-[120px] pt-14">
      <div className="ns-empty">
        <Trophy aria-hidden />
        <b>まだランキングデータがありません。</b>
        <p>大会が完了するとここに反映されます。</p>
      </div>
    </div>
  );
}

function Segmented({ value, onChange, options, label }: {
  value: string; onChange: (v: string) => void; options: [string, string][]; label: string;
}) {
  return (
    <div className="ns-seg" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}
