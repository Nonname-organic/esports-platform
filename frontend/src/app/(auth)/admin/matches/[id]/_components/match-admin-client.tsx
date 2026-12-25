"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronRight, ExternalLink, Loader2, SlidersHorizontal } from "lucide-react";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import o from "@/components/night/org.module.css";
import s from "@/components/night/admin.module.css";
import { cn } from "@/lib/utils";
import { useTournamentPermissions } from "@/features/tournament-staff/api/staff-api";
import { useMatchAdmin } from "@/features/matches/hooks/use-match-admin";
import type { MatchDetail } from "@/types/match";
import { MatchHeader } from "./match-header";
import { StatusControls } from "./status-controls";
import { LineupPanel } from "./lineup-panel";
import { GameManager } from "./game-manager";
import { BanPickPanel } from "./banpick-panel";
import { ScoreboardImport } from "./scoreboard-import";
import { StreamSetting } from "./stream-setting";
import { WsIndicator } from "./ws-indicator";

interface MatchAdminClientProps {
  matchId: string;
  initialMatch: MatchDetail;
  game: string;
}

export function MatchAdminClient({ matchId, initialMatch, game }: MatchAdminClientProps) {
  const router = useRouter();
  // 主催者・管理者と、「試合の運営」か「出場登録と交代」を任された大会スタッフ（判定はサーバーが毎回行う）
  const perms = useTournamentPermissions(initialMatch.tournament_id);
  const canMatches = perms.can("matches");
  const canLineups = perms.can("lineups");

  // 権限チェック（クライアント側）
  useEffect(() => {
    if (perms.loaded && !canMatches && !canLineups) {
      router.replace("/dashboard");
    }
  }, [perms.loaded, canMatches, canLineups, router]);

  const {
    match,
    isLoading,
    wsStatus,
    startMatch,
    updateScore,
    registerResult,
    registerBanPick,
  } = useMatchAdmin(matchId, initialMatch);

  // 見出しは読み込み中も出す（サーバーで取った試合で描ける）
  const m = match ?? initialMatch;
  const hero = (
    <PageHero
      img={PHOTO.stage}
      imgPos="center 45%"
      height={270}
      crumb={
        <nav aria-label="パンくずリスト" className="ns-crumb">
          <Link href="/dashboard">ダッシュボード</Link>
          <ChevronRight aria-hidden />
          <Link href={`/tournaments/${m.tournament_id}`}>大会</Link>
          <ChevronRight aria-hidden />
          <span aria-current="page">試合管理</span>
        </nav>
      }
      eyebrow={<><SlidersHorizontal aria-hidden className="h-3.5 w-3.5" />MATCH CONTROL</>}
      title="試合管理"
      sub={`Round ${m.round_number} · ${m.format} · ID: ${matchId.slice(0, 8)}`}
      actions={
        <>
          <WsIndicator status={wsStatus} />
          <Link href={`/matches/${matchId}`} target="_blank" rel="noopener noreferrer" className="ns-btn-line">
            <ExternalLink aria-hidden />観戦ページ
          </Link>
        </>
      }
    />
  );

  if (isLoading && !match) {
    return (
      <>
        {hero}
        <div className="grid place-items-center py-24">
          <Loader2 className="h-8 w-8 animate-spin text-[var(--v2)]" aria-label="読み込み中" />
        </div>
      </>
    );
  }

  if (!match) return null;

  return (
    <>
      {hero}
      <div className={cn("ns-pad", o.wide)}>
        <MatchHeader match={match} />

        {/* ステータスコントロール */}
        {canMatches && (
          <StatusControls
            match={match}
            startMatch={startMatch}
            registerResult={registerResult}
          />
        )}

        {/* RC4: 出場登録（開始で固定）と交代 */}
        {canLineups && <LineupPanel match={match} />}

        {canMatches && (
          <>
            <div className={s.g2}>
              {/* ゲーム管理 */}
              <GameManager match={match} game={game} updateScore={updateScore} />

              {/* Ban/Pick */}
              <BanPickPanel match={match} game={game} registerBanPick={registerBanPick} />
            </div>

            <StreamSetting match={match} />

            {/* スコアボード画像から選手成績を一括登録 */}
            <ScoreboardImport match={match} />
          </>
        )}
      </div>
    </>
  );
}
