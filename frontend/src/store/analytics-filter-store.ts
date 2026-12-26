"use client";

import { create } from "zustand";
import type { GameType } from "@/types/tournament";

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
  /** マップ別の構成・ヒートマップそれぞれの絞り込み（空文字はすべて） */
  compMap: string;
  compAgent: string;
  heatMap: string;
  heatAgent: string;

  setGame: (game: GameType) => void;
  setTournamentId: (id: string) => void;
  setTeamId: (id: string) => void;
  setDateFrom: (date: string) => void;
  setDateTo: (date: string) => void;
  setCompMap: (map: string) => void;
  setCompAgent: (agent: string) => void;
  setHeatMap: (map: string) => void;
  setHeatAgent: (agent: string) => void;
  reset: () => void;
}

const DEFAULT: Pick<
  AnalyticsFilterState,
  "game" | "tournamentId" | "teamId" | "dateFrom" | "dateTo"
  | "compMap" | "compAgent" | "heatMap" | "heatAgent"
> = {
  game: "VALORANT",
  tournamentId: "",
  teamId: "",
  dateFrom: thirtyDaysAgo,
  dateTo: today,
  compMap: "",
  compAgent: "",
  heatMap: "",
  heatAgent: "",
};

export const useAnalyticsFilterStore = create<AnalyticsFilterState>((set) => ({
  ...DEFAULT,
  setGame: (game) => set({ game }),
  setTournamentId: (tournamentId) => set({ tournamentId }),
  setTeamId: (teamId) => set({ teamId }),
  setDateFrom: (dateFrom) => set({ dateFrom }),
  setDateTo: (dateTo) => set({ dateTo }),
  setCompMap: (compMap) => set({ compMap }),
  setCompAgent: (compAgent) => set({ compAgent }),
  setHeatMap: (heatMap) => set({ heatMap }),
  setHeatAgent: (heatAgent) => set({ heatAgent }),
  reset: () => set(DEFAULT),
}));
