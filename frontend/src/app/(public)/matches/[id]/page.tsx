"use client";

import { use, useState, useEffect, useCallback, type CSSProperties } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import {
  ChevronRight, Wifi, WifiOff, LayoutDashboard, Map, Shield,
  BarChart2, Clock, Users, Trophy, AlertTriangle,
} from "lucide-react";
import { matchApi } from "@/features/matches/api/match-api";
import { cn } from "@/lib/utils";
import pf from "@/components/night/profile.module.css";
import m from "@/components/night/match.module.css";
import { PHOTO } from "@/components/night/photos";
import type { MatchDetail, WSMessage } from "@/types/match";
import type { ApiResponse } from "@/types/tournament";
import { MatchHero } from "./_components/match-hero";
import { ResultReportCard } from "./_components/result-report-card";
import { MatchLineup } from "./_components/match-lineup";
import { OverviewTab } from "./_components/overview-tab";
import { MapsTab } from "./_components/maps-tab";
import { BanPickTab } from "./_components/banpick-tab";
import { TimelineTab } from "./_components/timeline-tab";
import { MatchResult } from "./_components/match-result";
import { PlayerStatsTab } from "./_components/player-stats-tab";
import { TeamStatsTab } from "./_components/team-stats-tab";

type TabId = "overview" | "maps" | "player_stats" | "team_stats" | "banpick" | "timeline";

const TABS: { id: TabId; label: string; icon: React.ElementType }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "maps", label: "Maps", icon: Map },
  { id: "player_stats", label: "Player Stats", icon: Users },
  { id: "team_stats", label: "Team Stats", icon: BarChart2 },
  { id: "banpick", label: "Ban/Pick", icon: Shield },
  { id: "timeline", label: "Timeline", icon: Clock },
];

interface Props {
  params: Promise<{ id: string }>;
}

export default function MatchSpectatorPage({ params }: Props) {
  const { id } = use(params);
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [wsStatus, setWsStatus] = useState<"connecting" | "connected" | "disconnected">("connecting");

  const { data: response, isLoading, error } = useQuery<ApiResponse<MatchDetail>>({
    queryKey: ["matches", "detail", id],
    queryFn: () => matchApi.get(id),
    staleTime: 30 * 1000,
    refetchInterval: (query) => query.state.data?.data?.status === "ongoing" ? 30000 : false,
  });

  const connect = useCallback(() => {
    // API別ホスト構成（Netlify+Render等）ではWSはプロキシを通らないため、
    // NEXT_PUBLIC_WS_URL があればそちらへ直結する。未設定時は同一オリジン
    const wsBase =
      process.env.NEXT_PUBLIC_WS_URL ??
      window.location.origin.replace(/^http/, "ws");
    const ws = new WebSocket(`${wsBase}/ws/matches/${id}`);
    setWsStatus("connecting");
    let retryTimer: ReturnType<typeof setTimeout>;

    ws.onopen = () => setWsStatus("connected");
    ws.onerror = () => setWsStatus("disconnected");
    ws.onclose = () => {
      setWsStatus("disconnected");
      retryTimer = setTimeout(connect, 3000);
    };
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as WSMessage;
        if (msg.type === "ping") { ws.send(JSON.stringify({ type: "pong" })); return; }
        if (msg.type === "score_update") {
          qc.setQueryData(["matches", "detail", id], (old: ApiResponse<MatchDetail> | undefined) => {
            if (!old) return old;
            return {
              ...old,
              data: {
                ...old.data,
                games: old.data.games.map((g) =>
                  g.game_number === msg.game_number
                    ? { ...g, team1_score: msg.team1_score, team2_score: msg.team2_score }
                    : g,
                ),
              },
            };
          });
        }
        if (msg.type === "match_complete") {
          qc.invalidateQueries({ queryKey: ["matches", "detail", id] });
        }
      } catch { /* ignore */ }
    };
    return () => { clearTimeout(retryTimer); ws.close(); };
  }, [id, qc]);

  useEffect(() => {
    const cleanup = connect();
    return cleanup;
  }, [connect]);

  const match = response?.data;

  if (isLoading) {
    return (
      <div className="ns-wrap" style={{ paddingTop: 34, paddingBottom: 110 }} aria-busy="true">
        <div className={pf.skel} style={{ height: 16, width: 220 }} />
        <div className={pf.skel} style={{ height: 260, marginTop: 200, borderRadius: 22 }} />
        <div className={pf.skel} style={{ height: 300, marginTop: 20, borderRadius: 22 }} />
      </div>
    );
  }

  if (error || !match) {
    return (
      <div className="ns-wrap" style={{ paddingTop: 80, paddingBottom: 110 }}>
        <div className="ns-empty" data-error="">
          <AlertTriangle aria-hidden="true" />
          <b>試合データの取得に失敗しました</b>
          <Link href="/tournaments" className="ns-btn-line">大会一覧に戻る</Link>
        </div>
      </div>
    );
  }

  const isLive = match.status === "ongoing";
  const isCompleted = match.status === "completed";
  const team1Wins = match.games.filter((g) => g.winner_id === match.team1?.id).length;
  const team2Wins = match.games.filter((g) => g.winner_id === match.team2?.id).length;

  return (
    <>
      <section className={cn("ns-phero", pf.heroTop, m.band)} style={{ "--ph": "360px" } as CSSProperties}>
        <div className="ns-photo" style={{ "--img": `url(${PHOTO.arena})`, "--pos": "center 45%" } as CSSProperties} />
        <div className="ns-phero-shade" />
        <div className="ns-grain" />
        <div className="ns-wrap ns-phero-in">
          <div className={m.mtop}>
            <div className={m.r1}>
              <nav aria-label="パンくずリスト" className="ns-crumb">
                <Link href="/tournaments">大会一覧</Link>
                {match.tournament_id && (
                  <>
                    <ChevronRight aria-hidden="true" />
                    <Link href={`/tournaments/${match.tournament_id}`}>大会詳細</Link>
                  </>
                )}
                <ChevronRight aria-hidden="true" />
                <span aria-current="page">Match Center</span>
              </nav>

              {isLive && (wsStatus === "connected" ? (
                <span className={m.ws}><i /><Wifi aria-hidden="true" />LIVE</span>
              ) : (
                <span className={m.ws} data-off=""><WifiOff aria-hidden="true" />接続中...</span>
              ))}
            </div>
            {isCompleted && (
              <p className={m.donebar}>
                <Trophy aria-hidden="true" /><b>試合終了</b>— MVP・チームスタッツはページ下部に表示されます
              </p>
            )}
          </div>
        </div>
      </section>

      <div className="ns-wrap">
        <MatchHero match={match} team1Wins={team1Wins} team2Wins={team2Wins} />

        <div className={m.row2}>
          {!isCompleted && <ResultReportCard match={match} />}
          <MatchLineup match={match} />
        </div>

        <nav className={pf.ptabs} aria-label="試合詳細タブ">
          {TABS.map(({ id: tabId, label, icon: Icon }) => (
            <button key={tabId} type="button" aria-pressed={activeTab === tabId} onClick={() => setActiveTab(tabId)}>
              <Icon aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>

        <div className={pf.tabc} style={isCompleted ? { paddingBottom: 40 } : undefined}>
          {activeTab === "overview" && <OverviewTab match={match} />}
          {activeTab === "maps" && <MapsTab match={match} />}
          {activeTab === "player_stats" && <PlayerStatsTab match={match} />}
          {activeTab === "team_stats" && <TeamStatsTab match={match} />}
          {activeTab === "banpick" && <BanPickTab match={match} />}
          {activeTab === "timeline" && <TimelineTab match={match} />}
        </div>

        {isCompleted && (
          <section className={m.rs}>
            <h2><Trophy aria-hidden="true" />試合結果</h2>
            <MatchResult match={match} />
          </section>
        )}
      </div>
    </>
  );
}
