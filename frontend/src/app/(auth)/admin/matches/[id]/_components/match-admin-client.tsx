"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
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

  if (isLoading && !match) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
      </div>
    );
  }

  if (!match) return null;

  return (
    <div className="space-y-5">
      {/* WS状態 + ヘッダー */}
      <div className="flex items-center justify-end">
        <WsIndicator status={wsStatus} />
      </div>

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
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* ゲーム管理 */}
            <GameManager match={match} game={game} updateScore={updateScore} />

            {/* Ban/Pick */}
            <BanPickPanel match={match} game={game} registerBanPick={registerBanPick} />
          </div>

          {/* スコアボード画像から選手成績を一括登録 */}
          <StreamSetting match={match} />

          <ScoreboardImport match={match} />
        </>
      )}
    </div>
  );
}
