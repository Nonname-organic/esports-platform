"use client";

import { useState, type CSSProperties } from "react";
import { SELECTABLE_GAMES } from "@/types/tournament";
import Link from "next/link";
import { Trophy, Crown, Loader2, Medal } from "lucide-react";
import { cn } from "@/lib/utils";
import { useGlobalRankings, usePlayerRankings } from "@/features/rankings/hooks/use-rankings";
import type { LeaderboardEntry, PlayerLeaderboardEntry, SeasonScope } from "@/features/rankings/api/ranking-api";
import { RankBadge } from "@/components/rank-badge";
import { AnimatedNumber } from "@/components/live/animated-number";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import s from "./rankings.module.css";

// 選択可能タイトルは SELECTABLE_GAMES に一元化（現在は VALORANT のみ）
const GAMES = SELECTABLE_GAMES.map((g) => g.value);
type Scope = "team" | "player";

export function RankingsClient() {
  const [scope, setScope] = useState<Scope>("team");
  const [game, setGame] = useState<string | undefined>(undefined);
  const [season, setSeason] = useState<SeasonScope>("all");

  const team = useGlobalRankings({ game, season, limit: 50 });
  const player = usePlayerRankings({ game, season, limit: 50 });
  const isLoading = scope === "team" ? team.isLoading : player.isLoading;

  return (
    <>
      <PageHero
        frame="wrap"
        height={380}
        img={PHOTO.arena}
        imgPos="0% 35%"
        className={s.hero}
        eyebrow="COMPETITIVE"
        title="RANKINGS"
        lat
        titleClassName={s.title}
        sub="大会成績から算出した実力ランキング。頂点を目指せ。"
      />
      <div className="ns-wrap">
        <div className={cn("ns-panel", s.ctl)} data-glass>
          <Segmented lg label="対象" value={scope} onChange={(v) => setScope(v as Scope)} options={[["team", "チーム"], ["player", "プレイヤー"]]} />
          <span className={s.fdiv} aria-hidden />
          <Segmented label="期間" value={season} onChange={(v) => setSeason(v as SeasonScope)} options={[["all", "全期間"], ["current", "今季"], ["previous", "前季"]]} />
          <div className={cn("ns-pills", s.games)} role="group" aria-label="ゲーム">
            <button type="button" className="ns-pill" data-en aria-pressed={!game} onClick={() => setGame(undefined)}>All Games</button>
            {GAMES.map((g) => (
              <button key={g} type="button" className="ns-pill" data-en aria-pressed={game === g} onClick={() => setGame(g)}>{g}</button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-24"><Loader2 className="h-8 w-8 animate-spin text-brand-400" /></div>
        ) : scope === "team" ? (
          <TeamBoard rows={team.data ?? []} />
        ) : (
          <PlayerBoard rows={player.data ?? []} />
        )}
      </div>
    </>
  );
}

// ── Team ─────────────────────────────────────────────────────────────────────
function TeamBoard({ rows }: { rows: LeaderboardEntry[] }) {
  if (rows.length === 0) return <Empty />;
  const top = rows.slice(0, 3);
  return (
    <div className={s.board} data-scope="team">
      {top.length >= 3 && (
        <div className={s.podium}>
          {[top[1], top[0], top[2]].map((e) => (
            <Podium key={e.team_id} href={`/teams/${e.team_id}`} place={e === top[0] ? 1 : e === top[1] ? 2 : 3} tier={tier(e)}
              progress={e.progress} logo={e.team_logo_url} tag={e.team_tag} name={e.team_name} rp={e.rp} />
          ))}
        </div>
      )}
      <div className={s.bh} aria-hidden>
        <span>順位</span><span>チーム</span><span>Tier</span><span className={s.r}>RP</span><span className={s.r}>優勝</span><span className={s.r}>勝率</span>
      </div>
      <ul className={s.rows}>
        {rows.map((e) => (
          <Row key={e.team_id} href={`/teams/${e.team_id}`} rank={e.rank} change={e.rank_change} tier={tier(e)}
            logo={e.team_logo_url} tag={e.team_tag} name={e.team_name} game={e.game} rp={e.rp}
            c1={String(e.championships)} c2={`${(e.win_rate * 100).toFixed(0)}%`} />
        ))}
      </ul>
    </div>
  );
}

// ── Player ───────────────────────────────────────────────────────────────────
function PlayerBoard({ rows }: { rows: PlayerLeaderboardEntry[] }) {
  if (rows.length === 0) return <Empty />;
  const top = rows.slice(0, 3);
  return (
    <div className={s.board} data-scope="player">
      {top.length >= 3 && (
        <div className={s.podium}>
          {[top[1], top[0], top[2]].map((e) => (
            <Podium key={e.player_id} href={`/players/${e.player_id}`} place={e === top[0] ? 1 : e === top[1] ? 2 : 3} tier={tier(e)}
              progress={e.progress} logo={null} tag={e.in_game_name} name={e.in_game_name} rp={e.rp} />
          ))}
        </div>
      )}
      <div className={s.bh} aria-hidden>
        <span>順位</span><span>プレイヤー</span><span>Tier</span><span className={s.r}>RP</span><span className={s.r}>MVP</span>
      </div>
      <ul className={s.rows}>
        {rows.map((e) => (
          <Row key={e.player_id} href={`/players/${e.player_id}`} rank={e.rank} change={e.rank_change} tier={tier(e)}
            logo={null} tag={e.in_game_name} name={e.in_game_name} game={e.game} rp={e.rp} c1={`⭐ ${e.mvps}`} />
        ))}
      </ul>
    </div>
  );
}

// ── 共通 ─────────────────────────────────────────────────────────────────────
type Tier = { key: string; label: string; color: string };
function tier(e: { tier_key: string; tier_label: string; tier_color: string }): Tier {
  return { key: e.tier_key, label: e.tier_label, color: e.tier_color };
}

/** 前回比の順位変動（▲上昇 / ▼下降 / −変動なし / 未取得は非表示） */
function RankChange({ change }: { change?: number | null }) {
  if (change == null) return null;
  if (change === 0) return <span className={s.ch} data-dir="same">−</span>;
  const up = change > 0;
  return <span className={s.ch} data-dir={up ? "up" : "down"}>{up ? "▲" : "▼"}{Math.abs(change)}</span>;
}

function Row({
  href, rank, change, tier, logo, tag, name, game, rp, c1, c2,
}: {
  href: string; rank: number; change?: number | null; tier: Tier; logo: string | null; tag: string; name: string; game: string;
  rp: number; c1: string; c2?: string;
}) {
  return (
    <li style={{ "--t": tier.color } as CSSProperties}>
      <Link href={href} className={s.br}>
        <span className={s.rk}><b>{rank}</b><RankChange change={change} /></span>
        <span className={s.tm}>
          <span className="ns-tav">{logo ? <img src={logo} alt="" className="!object-contain" /> : tag.slice(0, 2)}</span>
          <span><b>{name}</b><small>{game}</small></span>
        </span>
        <span className={s.tierCell}><RankBadge tierKey={tier.key} label={tier.label} color={tier.color} /></span>
        <span className={cn(s.n, s.r)}><AnimatedNumber value={rp} durationMs={900} /></span>
        <span className={cn(s.m, s.r)}>{c1}</span>
        {c2 != null && <span className={cn(s.m, s.r)}>{c2}</span>}
      </Link>
    </li>
  );
}

function Podium({
  href, place, tier, progress, logo, tag, name, rp,
}: {
  href: string; place: 1 | 2 | 3; tier: Tier; progress: number; logo: string | null; tag: string; name: string; rp: number;
}) {
  const Icon = place === 1 ? Crown : Medal;
  return (
    <Link href={href} className={s.pd} data-place={place} style={{ "--t": tier.color } as CSSProperties}>
      <Icon className={s.pi} aria-hidden />
      <RankBadge variant="ring" className={s.ring} tierKey={tier.key} label={tier.label} color={tier.color} progress={progress} ringLarge={place === 1} pulse={place === 1} />
      <span className={s.plg}>{logo ? <img src={logo} alt="" /> : tag.slice(0, 2)}</span>
      <p className={s.nm}>{name}</p>
      <p className={s.rp}><AnimatedNumber value={rp} durationMs={1100} /><small>RP</small></p>
    </Link>
  );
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

function Segmented({ value, onChange, options, label, lg }: {
  value: string; onChange: (v: string) => void; options: [string, string][]; label: string; lg?: boolean;
}) {
  return (
    <div className="ns-seg" data-lg={lg || undefined} role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}
