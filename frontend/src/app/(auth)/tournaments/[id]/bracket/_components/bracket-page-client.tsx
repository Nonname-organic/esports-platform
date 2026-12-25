"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Trophy } from "lucide-react";
import { BracketView } from "@/features/tournaments/components/bracket/bracket-view";
import { useBracket, tournamentKeys } from "@/features/tournaments/hooks/use-tournaments";
import { cn } from "@/lib/utils";
import b from "@/components/night/bracket.module.css";
import type { BracketResponse, BracketTheme } from "@/types/tournament";

interface Props {
  tournamentId: string;
  initialBracket: BracketResponse | null;
  theme?: BracketTheme | null;
}

export function BracketPageClient({ tournamentId, initialBracket, theme }: Props) {
  const qc = useQueryClient();

  useEffect(() => {
    if (initialBracket) {
      qc.setQueryData(tournamentKeys.bracket(tournamentId), {
        data: initialBracket,
        meta: null,
      });
    }
  }, [initialBracket, tournamentId, qc]);

  const { data: bracket, isLoading, isFetching, refetch } = useBracket(tournamentId);
  const display = bracket ?? initialBracket;

  if (isLoading && !initialBracket) {
    return (
      <div className={cn("ns-panel", b.bload)} data-glass>
        <i aria-hidden />
      </div>
    );
  }

  if (!display) {
    return (
      <section className={cn("ns-panel", b.bemp)} data-glass>
        <Trophy aria-hidden />
        <b>ブラケットはまだ生成されていません</b>
        <p>大会開始後に主催者がブラケットを生成します</p>
      </section>
    );
  }

  return (
    <div>
      <div className={b.cli}>
        {/* 自動更新の案内は上の帯に出しているので、ここは更新中だけ表示する */}
        {isFetching && <span>更新中...</span>}
        <button type="button" onClick={() => refetch()} disabled={isFetching} className="ns-btn-line" data-small>
          <RefreshCw aria-hidden className={isFetching ? "animate-spin" : undefined} />
          手動更新
        </button>
      </div>
      <BracketView bracket={display} theme={theme} />
    </div>
  );
}
