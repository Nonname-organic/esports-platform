"use client";

import { Trophy, Users, Shield } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import p from "@/components/night/profile.module.css";
import { usePlayerAchievements } from "@/features/career/hooks/use-career";
import type { Player } from "@/types/player";
import { TournamentTable, type TournamentRow } from "./shared/tournament-table";
import { PlayerActivity } from "./PlayerActivity";

interface Props {
  player: Player;
  playerId: string;
}

export function PlayerHistory({ player, playerId }: Props) {
  const { data: achievements, isLoading: achLoading } = usePlayerAchievements(playerId);

  const tournamentRows: TournamentRow[] = (achievements ?? []).map((a) => ({
    id: a.id,
    name: a.title,
    placement: a.type === "champion" ? "優勝" : a.type === "top4" ? "TOP4" : a.description ?? null,
    date: a.earned_at,
    href: a.tournament_id ? `/tournaments/${a.tournament_id}` : undefined,
  }));

  return (
    <>
      {/* 最近の活動（公開イベント / Activity Feed） */}
      <PlayerActivity playerId={playerId} />

      {/* 大会履歴 */}
      <section className={cn("ns-panel", p.mt20)}>
        <h2 className={p.h2i}><Trophy aria-hidden />Tournament History</h2>
        {achLoading ? (
          <div className={p.skel} style={{ height: 160, marginTop: 14 }} />
        ) : tournamentRows.length > 0 ? (
          <TournamentTable rows={tournamentRows} />
        ) : (
          <div className={p.nodata}>
            <b className="block text-white">大会履歴がありません</b>
            大会参加後に表示されます。
          </div>
        )}
      </section>

      {/* 所属チーム履歴 */}
      <section className={cn("ns-panel", p.mt20)}>
        <h2 className={p.h2i}><Users aria-hidden />Team History</h2>
        {player.team_id ? (
          <Link href={`/teams/${player.team_id}`} className={p.cur} style={{ marginTop: 14 }}>
            <span className={p.lg2}><Shield aria-hidden /></span>
            <span><b>{player.team_name}</b><p>現在所属中</p></span>
          </Link>
        ) : (
          <div className={p.nodata}>
            <b className="block text-white">所属チーム履歴がありません</b>
            チームに加入すると履歴が表示されます。
          </div>
        )}
      </section>
    </>
  );
}
