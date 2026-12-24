import { Suspense, type CSSProperties } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChevronRight, Loader2 } from "lucide-react";
import { serverFetch } from "@/lib/api-client";
import { BackLink } from "@/components/back-link";
import { cn } from "@/lib/utils";
import p from "@/components/night/profile.module.css";
import type { Team, TeamStats } from "@/types/team";
import type { ApiResponse } from "@/types/tournament";
import { TeamHeader } from "./_components/team-header";
import { TeamTabs, type TeamTabId } from "./_components/team-tabs";
import { TeamLogLink } from "./_components/team-log-link";
import { OverviewTab } from "./_components/overview-tab";
import { PlayersTab } from "./_components/players-tab";
import { MatchesTab } from "./_components/matches-tab";
import { AnalyticsTab } from "./_components/analytics-tab";
import { CareerTab } from "./_components/career-tab";
import { RivalsTab } from "./_components/rivals-tab";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}

const VALID_TABS: TeamTabId[] = ["overview", "career", "players", "rivals", "matches", "analytics"];

function isValidTab(tab: string | undefined): tab is TeamTabId {
  return VALID_TABS.includes(tab as TeamTabId);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  try {
    const res = await serverFetch<ApiResponse<Team>>(
      `/api/v1/teams/${id}`,
      undefined,
      { cache: "force-cache", next: { revalidate: 60 } },
    );
    const t = res.data;
    return {
      title: `${t.name} [${t.tag}]`,
      description: t.description ?? `${t.game} チーム`,
      openGraph: {
        title: `${t.name} [${t.tag}]`,
        images: t.logo_url ? [{ url: t.logo_url }] : [],
      },
    };
  } catch {
    return { title: "チーム詳細" };
  }
}

export default async function TeamDetailPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { tab: rawTab } = await searchParams;
  const activeTab: TeamTabId = isValidTab(rawTab) ? rawTab : "overview";

  // SSR: チームデータ + 統計を並列取得
  let team: Team;
  let stats: TeamStats;

  try {
    const [teamRes, statsRes] = await Promise.all([
      serverFetch<ApiResponse<Team>>(
        `/api/v1/teams/${id}`,
        undefined,
        { cache: "no-store" },
      ),
      serverFetch<ApiResponse<TeamStats>>(
        `/api/v1/teams/${id}/stats`,
        undefined,
        { cache: "no-store" },
      ),
    ]);
    team = teamRes.data;
    stats = statsRes.data;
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

  return (
    <>
      {/* 帯（バナー画像。無ければ描いた背景）とパンくず（チーム名 > 公開ページ） */}
      <section className={cn("ns-phero", p.heroTop)} style={{ "--ph": "320px" } as CSSProperties}>
        {team.banner_url ? (
          <div className="ns-photo" style={{ "--img": `url(${JSON.stringify(team.banner_url)})`, "--pos": "center 40%" } as CSSProperties} />
        ) : (
          <div className="ns-art" />
        )}
        <div className="ns-phero-shade" />
        <div className="ns-grain" />
        <div className="ns-wrap ns-phero-in">
          <BackLink />
          <nav aria-label="パンくずリスト" className="ns-crumb">
            <span className="truncate">{team.name}</span>
            <ChevronRight aria-hidden />
            <span aria-current="page">公開ページ</span>
          </nav>
        </div>
      </section>

      <div className="ns-wrap">
        <TeamHeader team={team} stats={stats} />
        <TeamLogLink id={id} />
        <TeamTabs activeTab={activeTab} id={id} />

        <div className={p.tabc}>
          <Suspense
            fallback={
              <div className="flex items-center justify-center py-24">
                <Loader2 className="h-8 w-8 animate-spin text-brand-400" />
              </div>
            }
          >
            {activeTab === "overview" && <OverviewTab team={team} stats={stats} />}
            {activeTab === "career" && <CareerTab teamId={id} />}
            {activeTab === "players" && <PlayersTab teamId={id} />}
            {activeTab === "rivals" && <RivalsTab teamId={id} />}
            {activeTab === "matches" && <MatchesTab teamId={id} />}
            {activeTab === "analytics" && <AnalyticsTab teamId={id} />}
          </Suspense>
        </div>
      </div>
    </>
  );
}
