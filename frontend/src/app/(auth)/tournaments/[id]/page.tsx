import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Loader2 } from "lucide-react";
import { serverFetch } from "@/lib/api-client";
import type { ApiResponse, TournamentDetail, BracketResponse } from "@/types/tournament";
import { TournamentHeader } from "./_components/tournament-header";
import { TournamentTabs, type TabId } from "./_components/tournament-tabs";
import { OverviewTab } from "./_components/overview-tab";
import { MatchesTab } from "./_components/matches-tab";
import { BracketTab } from "./_components/bracket-tab";
import { themeFromRules } from "@/features/tournaments/components/bracket/theme";
import { StandingsTab } from "./_components/standings-tab";
import { RulesTab } from "./_components/rules-tab";
import { AnalyticsTab } from "./_components/analytics-tab";
import s from "./_components/detail.module.css";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}

const VALID_TABS: TabId[] = ["overview", "matches", "bracket", "standings", "rules", "analytics"];

function isValidTab(tab: string | undefined): tab is TabId {
  return VALID_TABS.includes(tab as TabId);
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  try {
    const res = await serverFetch<ApiResponse<TournamentDetail>>(
      `/api/v1/tournaments/${id}`,
      undefined,
      { cache: "force-cache", next: { revalidate: 60 } },
    );
    const t = res.data;
    return {
      title: `${t.name}`,
      description: t.description ?? `${t.game} ${t.format} tournament — ${t.registered_teams}/${t.max_teams} teams`,
      // og:image は opengraph-image.tsx（動的生成カード）に一本化する。
      // ここで images を指定するとファイル規約より優先されてしまう
      openGraph: {
        title: t.name,
        description: t.description ?? undefined,
      },
    };
  } catch {
    return { title: "大会詳細" };
  }
}

export default async function TournamentDetailPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { tab: rawTab } = await searchParams;
  const activeTab: TabId = isValidTab(rawTab) ? rawTab : "overview";

  // SSR: 大会データ取得
  let tournament: TournamentDetail;
  try {
    const res = await serverFetch<ApiResponse<TournamentDetail>>(
      `/api/v1/tournaments/${id}`,
      undefined,
      { cache: "no-store" },
    );
    tournament = res.data;
  } catch (err: unknown) {
    if (err && typeof err === "object" && "status" in err && (err as { status: number }).status === 404) {
      notFound();
    }
    throw err;
  }

  // ブラケットをプリフェッチ（Bracket/Overview タブで使用）
  let initialBracket: BracketResponse | undefined;
  if (activeTab === "bracket" || activeTab === "overview") {
    try {
      const res = await serverFetch<ApiResponse<BracketResponse>>(
        `/api/v1/tournaments/${id}/bracket`,
        undefined,
        { cache: "no-store" },
      );
      initialBracket = res.data;
    } catch {
      // ブラケット未生成は正常ケース
    }
  }

  return (
    <div>
      {/* ヘッダー（パンくずリストを含む） */}
      <TournamentHeader tournament={tournament} />

      <div className="ns-pad">
        {/* タブナビゲーション */}
        <TournamentTabs activeTab={activeTab} id={id} />

        {/* タブコンテンツ */}
        <Suspense
          fallback={
            <div className="flex items-center justify-center py-24">
              <Loader2 className="h-8 w-8 animate-spin text-brand-400" />
            </div>
          }
        >
          {activeTab === "overview" ? (
            <OverviewTab tournament={tournament} />
          ) : (
            <div className={s.tv}>
              {activeTab === "matches" && (
                <MatchesTab tournamentId={id} tournament={tournament} />
              )}
              {activeTab === "bracket" && (
                <BracketTab
                  tournamentId={id}
                  initialBracket={initialBracket}
                  theme={themeFromRules(tournament.rules)}
                />
              )}
              {activeTab === "standings" && <StandingsTab tournamentId={id} />}
              {activeTab === "rules" && <RulesTab tournamentId={id} />}
              {activeTab === "analytics" && <AnalyticsTab tournament={tournament} />}
            </div>
          )}
        </Suspense>
      </div>
    </div>
  );
}
