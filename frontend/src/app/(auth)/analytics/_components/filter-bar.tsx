"use client";

import { ChevronDown, Filter, RotateCcw } from "lucide-react";
import { useAnalyticsFilterStore } from "@/store/analytics-filter-store";
import { useTournaments } from "@/features/tournaments/hooks/use-tournaments";
import { cn } from "@/lib/utils";
import { SELECTABLE_GAMES, type GameType } from "@/types/tournament";
import type { AnalyticsPeriod } from "@/types/analytics";
import s from "./analytics.module.css";

// 選択可能タイトルは SELECTABLE_GAMES に一元化（現在は VALORANT のみ）
const GAMES: GameType[] = SELECTABLE_GAMES.map((g) => g.value);

const PERIODS: { value: AnalyticsPeriod; label: string }[] = [
  { value: "7d", label: "7日" },
  { value: "30d", label: "30日" },
  { value: "90d", label: "90日" },
  { value: "all", label: "全期間" },
];

/** 統計が存在するのは完了済み大会のみ。シリーズ大会(vol.1,2,3等)を個別に選んで大会別統計を見る。 */
export function useCompletedTournaments(game: GameType) {
  const { data } = useTournaments({ game, status: "completed" });
  return (data?.pages.flatMap((p) => p.data) ?? []).filter((t) => t.game === game);
}

export function FilterBar() {
  const {
    game, tournamentId, dateFrom, dateTo, period,
    setGame, setTournamentId, setDateFrom, setDateTo, setPeriod, reset,
  } = useAnalyticsFilterStore();
  const tournaments = useCompletedTournaments(game);

  return (
    <div className={s.bar}>
      <span className={s.fl0}><Filter aria-hidden />フィルター</span>

      <div className="ns-seg" role="group" aria-label="ゲーム">
        {GAMES.map((g) => (
          <button key={g} type="button" data-en aria-pressed={game === g} onClick={() => { setGame(g); setTournamentId(""); }}>
            {g}
          </button>
        ))}
      </div>

      {/* 期間プリセット（トレンドの区切りの長さ） */}
      <div className="ns-seg" role="group" aria-label="期間">
        {PERIODS.map(({ value, label }) => (
          <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}>
            {label}
          </button>
        ))}
      </div>

      <div className={s.dr}>
        <input type="date" className="ns-inp" aria-label="開始日" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        <span>〜</span>
        <input type="date" className="ns-inp" aria-label="終了日" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
      </div>

      {/* 大会別統計（全大会 or 完了済み大会から個別選択） */}
      <span className="ns-selw">
        <select aria-label="大会" value={tournamentId} onChange={(e) => setTournamentId(e.target.value)}>
          <option value="">全大会</option>
          {tournaments.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
        <ChevronDown aria-hidden />
      </span>

      <button type="button" className={cn("ns-btn-line", s.reset)} data-small onClick={reset}>
        <RotateCcw aria-hidden />リセット
      </button>
    </div>
  );
}
