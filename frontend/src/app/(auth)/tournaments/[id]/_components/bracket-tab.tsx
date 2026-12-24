"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Trophy, RefreshCw } from "lucide-react";
import { useBracket, tournamentKeys } from "@/features/tournaments/hooks/use-tournaments";
import { BracketView } from "@/features/tournaments/components/bracket/bracket-view";
import b from "@/components/night/bracket.module.css";
import type { BracketResponse, BracketTheme } from "@/types/tournament";

interface BracketTabProps {
  tournamentId: string;
  initialBracket?: BracketResponse;
  theme?: BracketTheme | null;
}

export function BracketTab({ tournamentId, initialBracket, theme }: BracketTabProps) {
  const qc = useQueryClient();

  useEffect(() => {
    if (initialBracket) {
      qc.setQueryData(tournamentKeys.bracket(tournamentId), { data: initialBracket, meta: null });
    }
  }, [initialBracket, tournamentId, qc]);

  const { data: bracket, isLoading, isError, refetch, isFetching } = useBracket(tournamentId);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
      </div>
    );
  }

  if (isError || !bracket) {
    return (
      <div className="ns-empty">
        <Trophy aria-hidden />
        <b>ブラケットがまだありません</b>
        <p>大会が開始されるとブラケットが表示されます</p>
      </div>
    );
  }

  return (
    <div>
      <div className={b.cli}>
        <span>30秒ごとに自動更新</span>
        <button type="button" onClick={() => refetch()} disabled={isFetching} className="ns-btn-line" data-small>
          <RefreshCw aria-hidden className={isFetching ? "animate-spin" : undefined} />
          更新
        </button>
      </div>
      <BracketView bracket={bracket} theme={theme} />
    </div>
  );
}
