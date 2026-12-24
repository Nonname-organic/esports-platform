"use client";

import { useState } from "react";
import Link from "next/link";
import { Swords, ChevronLeft, ChevronRight, ExternalLink, AlertCircle } from "lucide-react";
import { useTeamMatches } from "@/features/teams/hooks/use-teams";
import p from "@/components/night/profile.module.css";
import type { TeamMatchSummary } from "@/types/team";

interface MatchesTabProps {
  teamId: string;
}

export function MatchesTab({ teamId }: MatchesTabProps) {
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const [pageIdx, setPageIdx] = useState(0);

  const { data, isLoading, isError, isFetching } = useTeamMatches(teamId, cursors[pageIdx]);

  const handleNext = () => {
    if (data?.meta.has_next && data.meta.cursor) {
      setCursors((c) => [...c.slice(0, pageIdx + 1), data.meta.cursor!]);
      setPageIdx((i) => i + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handlePrev = () => {
    if (pageIdx > 0) {
      setPageIdx((i) => i - 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  if (isLoading) {
    return (
      <div>
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className={p.skel} style={{ height: 72, marginTop: 10 }} />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="ns-empty" data-error>
        <AlertCircle aria-hidden />
        <b>試合履歴の読み込みに失敗しました</b>
      </div>
    );
  }

  const matches = data?.data ?? [];

  if (matches.length === 0 && pageIdx === 0) {
    return (
      <div className="ns-empty">
        <Swords aria-hidden />
        <b>試合履歴がありません</b>
      </div>
    );
  }

  return (
    <>
      <div className={isFetching ? p.fetching : undefined}>
        {matches.map((match) => (
          <TeamMatchCard key={match.id} match={match} />
        ))}
      </div>

      {/* ページネーション */}
      {(pageIdx > 0 || data?.meta.has_next) && (
        <div className={p.pgn}>
          <button type="button" className="ns-btn-line" data-small onClick={handlePrev} disabled={pageIdx === 0 || isFetching}>
            <ChevronLeft aria-hidden />
            前へ
          </button>
          <span>{pageIdx + 1} ページ目</span>
          <button type="button" className="ns-btn-line" data-small onClick={handleNext} disabled={!data?.meta.has_next || isFetching}>
            次へ
            <ChevronRight aria-hidden />
          </button>
        </div>
      )}
    </>
  );
}

function TeamMatchCard({ match }: { match: TeamMatchSummary }) {
  const isWin = match.result === "win";
  const isLoss = match.result === "loss";
  const scoreColor = isWin ? "#6ee7b7" : isLoss ? "#fda4af" : "var(--dim)";

  return (
    <div className={p.tmc}>
      {/* 結果 */}
      <span className={p.rb2} data-r={match.result ?? undefined}>{isWin ? "W" : isLoss ? "L" : "–"}</span>

      {/* 対戦相手 */}
      <span className={p.op}>
        <span className="ns-tav">
          {match.opponent?.logo_url ? (
            <img src={match.opponent.logo_url} alt={match.opponent.name} className="!object-contain" />
          ) : (
            match.opponent?.tag?.slice(0, 3) ?? "TBD"
          )}
        </span>
        <span>
          <b>{match.opponent?.name ?? "TBD"}</b>
          <small>{match.tournament_name}</small>
        </span>
      </span>

      {/* スコア */}
      <span className={p.sc} style={{ color: scoreColor }}>
        {match.team_score} – {match.opponent_score}
        <small>{match.format}</small>
      </span>

      {/* 日時 */}
      <time dateTime={match.played_at ?? undefined}>
        {match.played_at ? new Date(match.played_at).toLocaleDateString("ja-JP", { month: "numeric", day: "numeric" }) : ""}
      </time>

      <Link href={`/matches/${match.id}`} className={p.go} aria-label="試合詳細">
        <ExternalLink aria-hidden />
      </Link>
    </div>
  );
}
