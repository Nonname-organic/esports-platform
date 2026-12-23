"use client";

import { create } from "zustand";
import type { GameType } from "@/types/tournament";
import type { AnalyticsPeriod } from "@/types/analytics";

const today = new Date().toISOString().slice(0, 10);
const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
  .toISOString()
  .slice(0, 10);

interface AnalyticsFilterState {
  game: GameType;
  tournamentId: string;
  teamId: string;
  dateFrom: string;
  dateTo: string;
  period: AnalyticsPeriod;
  /** マップ別の構成とヒートマップだけに効く絞り込み（空文字はすべて） */
  map: string;
  agent: string;

  setGame: (game: GameType) => void;
  setTournamentId: (id: string) => void;
  setTeamId: (id: string) => void;
  setDateFrom: (date: string) => void;
  setDateTo: (date: string) => void;
  setPeriod: (period: AnalyticsPeriod) => void;
  setMap: (map: string) => void;
  setAgent: (agent: string) => void;
  reset: () => void;
}

const DEFAULT: Pick<
  AnalyticsFilterState,
  "game" | "tournamentId" | "teamId" | "dateFrom" | "dateTo" | "period" | "map" | "agent"
> = {
  game: "VALORANT",
  tournamentId: "",
  teamId: "",
  dateFrom: thirtyDaysAgo,
  dateTo: today,
  period: "30d",
  map: "",
  agent: "",
};

export const useAnalyticsFilterStore = create<AnalyticsFilterState>((set) => ({
  ...DEFAULT,
  setGame: (game) => set({ game }),
  setTournamentId: (tournamentId) => set({ tournamentId }),
  setTeamId: (teamId) => set({ teamId }),
  setDateFrom: (dateFrom) => set({ dateFrom }),
  setDateTo: (dateTo) => set({ dateTo }),
  setPeriod: (period) => set({ period }),
  setMap: (map) => set({ map }),
  setAgent: (agent) => set({ agent }),
  reset: () => set(DEFAULT),
}));
