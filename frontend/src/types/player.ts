import type { GameType } from "./tournament";

/** GET /api/v1/players/{id} の data（backend の PlayerPublicSchema と同じ形）。 */
export interface Player {
  id: string;
  in_game_name: string;
  /** 選手名の読み方（公開。034） */
  name_reading?: string | null;
  riot_id: string | null;
  riot_gamename: string | null;
  riot_tagline: string | null;
  game: GameType;
  rank: string | null;
  main_role: string | null;
  sub_roles: string[] | null;
  agent_pool: string[] | null;
  region: string | null;
  nationality: string | null;
  bio: string | null;
  twitter_handle: string | null;
  twitch_handle: string | null;
  stats_public: boolean;
  created_at: string;
  updated_at: string;
  username: string | null;
  avatar_url: string | null;
  team_id: string | null;
  team_name: string | null;
  /** tracker.gg のプロフィール。Riot ID に名前とタグがある VALORANT の選手だけ（backend が組み立てる）。 */
  tracker_url: string | null;
}

export interface PlayerCareerStats {
  total_matches: number;
  wins: number;
  losses: number;
  win_rate: number;
  total_games: number;
  avg_kills: number;
  avg_deaths: number;
  avg_assists: number;
  avg_kda: number;
  avg_score: number;
  first_blood_rate: number;
  most_played_agent: string | null;
  most_played_agent_games: number;
}

export interface PlayerKdaPoint {
  month: string;
  avg_kills: number;
  avg_deaths: number;
  avg_assists: number;
  avg_kda: number;
  matches: number;
}

export interface PlayerWinRatePoint {
  month: string;
  win_rate: number;
  rating: number;
  matches: number;
}

export interface AgentUsage {
  agent: string;
  games: number;
  wins: number;
  losses: number;
  win_rate: number;
  avg_kills: number;
  avg_deaths: number;
  avg_assists: number;
  avg_kda: number;
}

export interface PlayerAnalytics {
  kda_history: PlayerKdaPoint[];
  win_rate_history: PlayerWinRatePoint[];
  agent_usage: AgentUsage[];
}

export interface PlayerMatchHistory {
  id: string;
  match_id: string;
  tournament_name: string;
  my_team_name: string | null;
  opponent_team_name: string | null;
  result: "win" | "loss" | null;
  agent: string | null;
  kills: number;
  deaths: number;
  assists: number;
  kda: number;
  score: number;
  map_name: string | null;
  played_at: string | null;
}
