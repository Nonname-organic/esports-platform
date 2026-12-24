import { Suspense, type CSSProperties } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronRight, Loader2 } from "lucide-react";
import { serverFetch } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { PHOTO } from "@/components/night/photos";
import pf from "@/components/night/profile.module.css";
import type { Player, PlayerCareerStats } from "@/types/player";
import type { ApiResponse } from "@/types/tournament";
import { PlayerHeader } from "./_components/player-header";
import { PlayerTabs, type PlayerTabId } from "./_components/player-tabs";
import { PlayerOverview } from "./_components/PlayerOverview";
import { PlayerTournament } from "./_components/PlayerTournament";
import { PlayerAgents } from "./_components/PlayerAgents";
import { PlayerMaps } from "./_components/PlayerMaps";
import { PlayerMatches } from "./_components/PlayerMatches";
import { PlayerHistory } from "./_components/PlayerHistory";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}

const VALID_TABS: PlayerTabId[] = ["overview", "tournament", "agents", "maps", "matches", "history"];

function isValidTab(tab: string | undefined): tab is PlayerTabId {
  return VALID_TABS.includes(tab as PlayerTabId);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  try {
    const res = await serverFetch<ApiResponse<Player>>(
      `/api/v1/players/${id}`,
      undefined,
      { cache: "force-cache", next: { revalidate: 60 } },
    );
    const p = res.data;
    return {
      title: p.in_game_name,
      description: p.bio ?? `${p.game} プレイヤー${p.team_name ? ` — ${p.team_name}` : ""}`,
      openGraph: {
        title: p.in_game_name,
        images: p.avatar_url ? [{ url: p.avatar_url }] : [],
      },
    };
  } catch {
    return { title: "プレイヤー詳細" };
  }
}

export default async function PlayerDetailPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { tab: rawTab } = await searchParams;
  const activeTab: PlayerTabId = isValidTab(rawTab) ? rawTab : "overview";

  // SSR: プレイヤー（必須）。存在しない場合のみ404。
  let player: Player;
  try {
    const playerRes = await serverFetch<ApiResponse<Player>>(
      `/api/v1/players/${id}`,
      undefined,
      { cache: "no-store" },
    );
    player = playerRes.data;
  } catch (err: unknown) {
    if (
      err &&
      typeof err === "object" &&
      "status" in err &&
      (err as { status: number }).status === 404
    ) {
      notFound();
    }
    throw err;
  }

  // スタッツは任意（未集計の新規プレイヤーでもページを404にしない）
  const EMPTY_STATS: PlayerCareerStats = {
    total_matches: 0, wins: 0, losses: 0, win_rate: 0, total_games: 0,
    avg_kills: 0, avg_deaths: 0, avg_assists: 0, avg_kda: 0, avg_score: 0,
    first_blood_rate: 0, most_played_agent: null, most_played_agent_games: 0,
  };
  let stats: PlayerCareerStats = EMPTY_STATS;
  try {
    const statsRes = await serverFetch<ApiResponse<PlayerCareerStats>>(
      `/api/v1/players/${id}/stats`,
      undefined,
      { cache: "no-store" },
    );
    stats = statsRes.data ?? EMPTY_STATS;
  } catch {
    // /stats 未集計・取得失敗は許容（空スタッツで表示）
  }

  return (
    <>
      {/* 帯（客席の写真）とパンくずリスト */}
      <section className={cn("ns-phero", pf.heroTop)} style={{ "--ph": "300px" } as CSSProperties}>
        <div className="ns-photo" style={{ "--img": `url(${PHOTO.confetti})`, "--pos": "center 38%" } as CSSProperties} />
        <div className="ns-phero-shade" />
        <div className="ns-grain" />
        <div className="ns-pad ns-phero-in">
          <nav aria-label="パンくずリスト" className="ns-crumb">
            <Link href="/tournaments">大会一覧</Link>
            <ChevronRight aria-hidden />
            {player.team_id && (
              <>
                <Link href={`/teams/${player.team_id}`}>{player.team_name ?? "チーム"}</Link>
                <ChevronRight aria-hidden />
              </>
            )}
            <span aria-current="page" className="min-w-0 shrink truncate">{player.in_game_name}</span>
          </nav>
        </div>
      </section>

      <div className="ns-pad">
        {/* ヘッダー */}
        <PlayerHeader player={player} stats={stats} />

        {/* タブナビゲーション */}
        <PlayerTabs activeTab={activeTab} id={id} />

        {/* タブコンテンツ */}
        <div className={pf.tabc}>
          <Suspense
            fallback={
              <div className="flex items-center justify-center py-24">
                <Loader2 className="h-8 w-8 animate-spin text-brand-400" />
              </div>
            }
          >
            {activeTab === "overview" && <PlayerOverview player={player} playerId={id} />}
            {activeTab === "tournament" && <PlayerTournament playerId={id} />}
            {activeTab === "agents" && <PlayerAgents playerId={id} />}
            {activeTab === "maps" && <PlayerMaps playerId={id} />}
            {activeTab === "matches" && <PlayerMatches playerId={id} />}
            {activeTab === "history" && <PlayerHistory player={player} playerId={id} />}
          </Suspense>
        </div>
      </div>
    </>
  );
}
