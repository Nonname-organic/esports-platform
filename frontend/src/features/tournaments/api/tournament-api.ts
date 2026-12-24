import { apiClient } from "@/lib/api-client";
import type {
  ApiResponse,
  BracketResponse,
  ListResponse,
  TournamentDetail,
  TournamentSummary,
  TournamentAttachment,
  GameType,
  TournamentStatus,
} from "@/types/tournament";

export type TournamentSortOrder = "start_at_asc" | "start_at_desc" | "created_at_desc";

export interface TournamentListParams {
  q?: string;
  game?: GameType;
  status?: TournamentStatus;
  sort?: TournamentSortOrder;
  month?: string; // "YYYY-MM"。その月に受付/開催する大会のみ
  cursor?: string;
  limit?: number;
}

/** 申請の当落は pending（審査中）/ approved（当選）/ waitlisted（補欠）/ rejected（落選）。 */
export type RegistrationState = "pending" | "approved" | "waitlisted" | "rejected" | "withdrawn";

export interface MyRegistration {
  registered: boolean;
  registration_id?: string;
  /** RC4: 名簿を管理できるか（チームのオーナー・正式な所属のキャプテン） */
  can_manage_roster?: boolean;
  status?: RegistrationState;
  team_id?: string;
  team_name?: string | null;
  /** 辞退できるか（申請が生きていて、組み合わせ生成前で、本人がオーナー・キャプテン）。サーバーが判定する */
  can_withdraw?: boolean;
  /** 034: チームへの質問の回答（運営の欄は公開のものだけ）・未回答の必須の質問・回答を直せるか */
  answers?: Record<string, string | number | boolean | string[]>;
  missing?: string[];
  can_edit_answers?: boolean;
}

export interface RegistrationInfo {
  id: string;
  team_id: string;
  team_name: string;
  team_tag: string;
  team_logo_url: string | null;
  status: "pending" | "approved" | "rejected" | "withdrawn" | "waitlisted";
  notes: string | null;
  registered_at: string;
}

export const tournamentApi = {
  list: (params?: TournamentListParams): Promise<ListResponse<TournamentSummary>> => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.game) qs.set("game", params.game);
    if (params?.status) qs.set("status", params.status);
    if (params?.sort) qs.set("sort", params.sort);
    if (params?.month) qs.set("month", params.month);
    if (params?.cursor) qs.set("cursor", params.cursor);
    if (params?.limit) qs.set("limit", String(params.limit));
    const query = qs.toString() ? `?${qs.toString()}` : "";
    return apiClient.get(`/api/v1/tournaments${query}`);
  },

  mine: (): Promise<ApiResponse<TournamentDetail[]>> =>
    apiClient.get("/api/v1/tournaments/mine"),

  get: (id: string): Promise<ApiResponse<TournamentDetail>> =>
    apiClient.get(`/api/v1/tournaments/${id}`),

  create: (data: {
    name: string;
    game: GameType;
    format: string;
    max_teams?: number;
    description?: string;
    prize_pool?: number;
    registration_start_at?: string;
    registration_end_at?: string;
    check_in_start_at?: string;
    check_in_end_at?: string;
    start_at?: string;
    end_at?: string;
    require_check_in?: boolean;
    is_public?: boolean;
    /** manual=主催者が個別承認 / auto=先着順で自動承認 */
    approval_mode?: string;
    /** 034: 大会の種類。指定すると、その種類の参加の質問のひな形が入る */
    style?: "competitive" | "streamer";
    rank_restriction?: Record<string, unknown>;
    /** ポイント制。ランクの質問に点数とチームの上限を付ける（質問が無ければサーバーが足す） */
    rank_points?: { points: Record<string, number>; team_cap: number };
    rules?: Record<string, unknown>;
    attachments?: TournamentAttachment[];
  }): Promise<ApiResponse<TournamentDetail>> =>
    apiClient.post("/api/v1/tournaments", data),

  uploadFile: (file: File): Promise<{ url: string; key: string; name: string; size: number; content_type: string }> => {
    const fd = new FormData();
    fd.append("file", file);
    return apiClient.upload("/api/v1/upload/file?purpose=tournament_attachment", fd);
  },

  /** 大会情報の更新。作成フォームで設定した項目をすべて後から編集できる。 */
  update: (
    id: string,
    data: Partial<{
      name: string;
      status: TournamentStatus;
      description: string;
      prize_pool: number;
      prize_currency: string;
      max_teams: number;
      min_teams: number;
      format: string;
      registration_start_at: string;
      registration_end_at: string;
      check_in_start_at: string;
      check_in_end_at?: string;
      start_at: string;
      end_at: string;
      is_public: boolean;
      require_check_in: boolean;
      require_team_membership: boolean;
      approval_mode: string;
      attachments: TournamentAttachment[];
      subtitle: string;
      banner_url: string;
      thumbnail_url: string;
      season: string;
      split: string;
      tier: string;
      visibility: string;
      seeding_type: string;
      age_restriction: Record<string, unknown>;
      region_restriction: Record<string, unknown>;
      rank_restriction: Record<string, unknown>;
      analytics_enabled: boolean;
      player_stats_enabled: boolean;
      ranking_enabled: boolean;
      /** 賞金内訳・配信・Discord・スポンサー・連絡先などの拡張項目（丸ごと差し替え） */
      rules: Record<string, unknown>;
    }>,
  ): Promise<ApiResponse<TournamentDetail>> =>
    apiClient.patch(`/api/v1/tournaments/${id}`, data),

  changeStatus: (id: string, status: TournamentStatus): Promise<ApiResponse<TournamentDetail>> =>
    apiClient.patch(`/api/v1/tournaments/${id}/status`, { status }),

  delete: (id: string): Promise<void> =>
    apiClient.delete(`/api/v1/tournaments/${id}`),

  /** 参加申請。自動承認の大会では approved / 定員超過時は waitlisted が返る。 */
  withdraw: (id: string): Promise<ApiResponse<{ status: string }>> =>
    apiClient.post(`/api/v1/tournaments/${id}/withdraw`),

  register: (id: string, teamId: string, notes?: string, extra?: {
    answers?: Record<string, unknown>; team_name_reading?: string;
  }): Promise<ApiResponse<{ status: string }>> =>
    apiClient.post(`/api/v1/tournaments/${id}/register`, { team_id: teamId, notes, ...extra }),

  /** 自分のチームの申請状況（未申請なら registered: false）。 */
  myRegistration: (id: string): Promise<ApiResponse<MyRegistration>> =>
    apiClient.get(`/api/v1/tournaments/${id}/my-registration`),

  listRegistrations: (id: string): Promise<ApiResponse<RegistrationInfo[]>> =>
    apiClient.get(`/api/v1/tournaments/${id}/registrations`),

  updateRegistration: (
    tournamentId: string,
    registrationId: string,
    status: "approved" | "rejected" | "pending",
  ): Promise<ApiResponse<RegistrationInfo>> =>
    apiClient.patch(
      `/api/v1/tournaments/${tournamentId}/registrations/${registrationId}?status=${status}`,
      {}
    ),

  generateBracket: (id: string): Promise<ApiResponse<BracketResponse>> =>
    apiClient.post(`/api/v1/tournaments/${id}/bracket`),

  getBracket: (id: string): Promise<ApiResponse<BracketResponse>> =>
    apiClient.get(`/api/v1/tournaments/${id}/bracket`),
};
