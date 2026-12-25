"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useRankings, usePlayerRankings } from "@/features/analytics/hooks/use-analytics";
import { rankingApi } from "@/features/rankings/api/ranking-api";
import { useAnalyticsFilterStore } from "@/store/analytics-filter-store";
import { cn } from "@/lib/utils";
import type { RankingEntry, PlayerRankingEntry } from "@/types/analytics";
import { Sec } from "./sec";
import s from "./analytics.module.css";

const MEDAL = ["🥇", "🥈", "🥉"];
const METAL = ["gold", "silver", "bronze"];
const wrColor = (w: number) => (w >= 60 ? "#34D399" : w >= 40 ? "#FBBF24" : "#FB7185");
const kdaColor = (v: number) => (v >= 3 ? "#4ade80" : v >= 1.5 ? "#fff" : "#f87171");

/** 1〜3 位は台の上に、4 位からは一覧に */
function Podium<T>({ rows, rank, card, row }: {
  rows: T[];
  rank: (r: T) => number;
  card: (r: T) => ReactNode;
  row: (r: T) => ReactNode;
}) {
  return (
    <>
      <div className={s.pod}>
        {rows.slice(0, 3).map((r, i) => (
          <div key={i} className={cn(s.kc, s.pc)} data-rank={METAL[rank(r) - 1]}>
            <div className={s.bg} />
            <p className={s.md}>{MEDAL[rank(r) - 1] ?? rank(r)}</p>
            {card(r)}
          </div>
        ))}
      </div>
      {rows.length > 3 && (
        <ol className={s.rl}>
          {rows.slice(3).map((r, i) => (
            <li key={i}><span className={s.rn}>{rank(r)}</span>{row(r)}</li>
          ))}
        </ol>
      )}
    </>
  );
}

// ── チームランキング ───────────────────────────────────────────────────────────

function TeamRanking({ data }: { data: RankingEntry[] }) {
  if (data.length === 0) return <p className={s.none}>ランキングデータがありません</p>;
  const logo = (t: RankingEntry, n: number) =>
    t.team_logo_url ? <img src={t.team_logo_url} alt="" data-logo /> : t.team_tag.slice(0, n);
  return (
    <Podium rows={data} rank={(t) => t.rank_position}
      card={(t) => {
        const w = Math.round(t.win_rate * 100);
        return (
          <>
            <p className={s.em}>{logo(t, 4)}</p>
            <p className={s.pnm}>{t.team_name}</p>
            <p className={s.tgx}>{t.team_tag}</p>
            <p className={s.v}>{t.points}<small>Pt</small></p>
            <p className={s.s}><b>{t.wins}</b>勝 <b>{t.losses}</b>敗 · 勝率 <b>{w}%</b></p>
          </>
        );
      }}
      row={(t) => {
        const w = Math.round(t.win_rate * 100);
        return (
          <>
            <span className={s.pp}>
              <span className="ns-tav">{logo(t, 2)}</span>
              <span><b>{t.team_name}</b><small>{t.team_tag}</small></span>
            </span>
            <span className={s.nums}>
              <span className={s.hide}><b>{t.wins}</b>勝 <b>{t.losses}</b>敗</span>
              <span className={s.wr}><span className={s.t}><i style={{ width: `${w}%`, background: wrColor(w) }} /></span>{w}%</span>
              <span><b>{t.points}</b> Pt</span>
            </span>
          </>
        );
      }}
    />
  );
}

// ── プレイヤーランキング ───────────────────────────────────────────────────────

function PlayerRanking({ data }: { data: PlayerRankingEntry[] }) {
  if (data.length === 0) return <p className={s.none}>プレイヤーデータがありません</p>;
  const face = (p: PlayerRankingEntry) => (p.avatar_url ? <img src={p.avatar_url} alt="" /> : p.player_name.charAt(0));
  const name = (p: PlayerRankingEntry) => p.in_game_name ?? p.player_name;
  const kd = (p: PlayerRankingEntry) => `${p.avg_kills.toFixed(1)}/${p.avg_deaths.toFixed(1)}`;
  return (
    <Podium rows={data} rank={(p) => p.rank}
      card={(p) => (
        <>
          <p className={s.em}>{face(p)}</p>
          <Link href={`/players/${p.player_id}`} className={s.pnm}>{name(p)}</Link>
          <p className={s.tgx}>{p.team_name ?? "—"}</p>
          <p className={s.v} style={{ color: kdaColor(p.avg_kda) }}>{p.avg_kda.toFixed(2)}<small>KDA</small></p>
          <p className={s.s}>K/D <b>{kd(p)}</b> · 勝率 <b>{(p.win_rate * 100).toFixed(0)}%</b></p>
        </>
      )}
      row={(p) => (
        <>
          <span className={s.pp}>
            <span className="ns-tav">{face(p)}</span>
            <span><b>{name(p)}</b><small>{p.team_name ?? "—"}</small></span>
          </span>
          <span className={s.nums}>
            <span>KDA <b style={{ color: kdaColor(p.avg_kda) }}>{p.avg_kda.toFixed(2)}</b></span>
            <span className={s.hide}>K/D <b>{kd(p)}</b></span>
            <span><b>{(p.win_rate * 100).toFixed(0)}%</b></span>
            <Link href={`/players/${p.player_id}`} aria-label={`${name(p)} のページを開く`}><ExternalLink aria-hidden /></Link>
          </span>
        </>
      )}
    />
  );
}

// ── セクション ────────────────────────────────────────────────────────────────

export function RankingsSection() {
  const { game, tournamentId } = useAnalyticsFilterStore();
  const { data: teamRankings, isLoading: isLoadingTeams } = useRankings(tournamentId);
  // 大会未選択（全大会）のときは大会別ランキングが引けないため、
  // 全大会の成績を合算した総合ランキングの上位20チームを表示する
  const { data: globalTeams, isLoading: isLoadingGlobal } = useQuery({
    queryKey: ["analytics", "global-team-rankings", game],
    queryFn: () => rankingApi.global({ game, limit: 20 }),
    select: (res) =>
      res.data.map<RankingEntry>((e) => ({
        rank_position: e.rank,
        team_id: e.team_id,
        team_name: e.team_name,
        team_tag: e.team_tag,
        team_logo_url: e.team_logo_url,
        points: e.rp,
        wins: e.wins,
        losses: e.losses,
        game_wins: 0,
        game_losses: 0,
        win_rate: e.win_rate,
      })),
    enabled: !tournamentId,
    staleTime: 60 * 1000,
  });
  const teamRows = tournamentId ? (teamRankings ?? []) : (globalTeams ?? []);
  const teamsLoading = tournamentId ? isLoadingTeams : isLoadingGlobal;

  const { data: playerRankings, isLoading: isLoadingPlayers } = usePlayerRankings({
    game,
    tournamentId: tournamentId || undefined,
    limit: 20,
  });

  return (
    <div className={s.rkg}>
      <Sec tag="TEAM RANKING" color="#F3C969" title="チームランキング" sub={tournamentId ? "大会内の順位" : "全大会合算 · 上位20"}>
        {teamsLoading ? <div className={s.skel} /> : <TeamRanking data={teamRows} />}
      </Sec>
      <Sec tag="PLAYER RANKING" color="#B9A8FF" title="プレイヤーランキング" sub="KDA順">
        {isLoadingPlayers ? <div className={s.skel} /> : <PlayerRanking data={playerRankings ?? []} />}
      </Sec>
    </div>
  );
}
