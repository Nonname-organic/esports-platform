import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { serverFetch } from "@/lib/api-client";
import type { ApiResponse, TournamentDetail } from "@/types/tournament";
import type { MatchDetail } from "@/types/match";
import { MatchAdminClient } from "./_components/match-admin-client";

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  try {
    const res = await serverFetch<ApiResponse<MatchDetail>>(
      `/api/v1/matches/${id}`,
      undefined,
      { cache: "no-store" },
    );
    const m = res.data;
    return {
      title: `[管理] ${m.team1?.name ?? "TBD"} vs ${m.team2?.name ?? "TBD"}`,
    };
  } catch {
    return { title: "試合管理" };
  }
}

export default async function MatchAdminPage({ params }: Props) {
  const { id } = await params;

  // 試合データ取得
  let match: MatchDetail;
  try {
    const res = await serverFetch<ApiResponse<MatchDetail>>(
      `/api/v1/matches/${id}`,
      undefined,
      { cache: "no-store" },
    );
    match = res.data;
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

  // トーナメント情報からゲーム種別を取得（マッププール表示用）
  let game = "VALORANT";
  try {
    const res = await serverFetch<ApiResponse<TournamentDetail>>(
      `/api/v1/tournaments/${match.tournament_id}`,
      undefined,
      { next: { revalidate: 300 } },
    );
    game = res.data.game;
  } catch {
    // ゲーム取得失敗時はデフォルトを使用
  }

  return <MatchAdminClient matchId={id} initialMatch={match} game={game} />;
}
