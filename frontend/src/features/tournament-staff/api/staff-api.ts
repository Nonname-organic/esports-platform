import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import type { ApiResponse } from "@/types/tournament";

/** 主催者がスタッフに任せられる操作の種類（大会の削除とスタッフの管理は主催者だけ） */
export type StaffPermission = "matches" | "lineups" | "registrations" | "bracket" | "info" | "status";

export const STAFF_PERMISSIONS: { key: StaffPermission; label: string }[] = [
  { key: "matches", label: "試合の運営" },
  { key: "lineups", label: "出場登録と交代" },
  { key: "registrations", label: "参加申請の審査" },
  { key: "bracket", label: "ブラケット（生成・デザイン）" },
  { key: "info", label: "大会情報の編集" },
  { key: "status", label: "大会の状態の変更" },
];

export interface StaffMember {
  id: string;
  tournament_id: string;
  user_id: string;
  username: string | null;
  avatar_url: string | null;
  status: "invited" | "accepted";
  permissions: StaffPermission[];
  created_at: string;
  responded_at: string | null;
}

export interface StaffAssignment extends StaffMember {
  tournament_name: string;
  tournament_status: string;
  game: string;
}

export interface MyTournamentPermissions {
  role: "admin" | "organizer" | "staff" | "none";
  permissions: StaffPermission[];
}

const base = (tournamentId: string) => `/api/v1/tournaments/${tournamentId}/staff`;

export const staffApi = {
  list: (tournamentId: string): Promise<ApiResponse<StaffMember[]>> => apiClient.get(base(tournamentId)),

  invite: (tournamentId: string, data: { username: string; permissions: StaffPermission[] }): Promise<ApiResponse<StaffMember>> =>
    apiClient.post(base(tournamentId), data),

  updatePermissions: (tournamentId: string, staffId: string, permissions: StaffPermission[]): Promise<ApiResponse<StaffMember>> =>
    apiClient.patch(`${base(tournamentId)}/${staffId}`, { permissions }),

  /** 主催者・管理者なら外す（招待の取り消しも）、本人ならスタッフをやめる */
  remove: (tournamentId: string, staffId: string): Promise<void> => apiClient.delete(`${base(tournamentId)}/${staffId}`),

  myPermissions: (tournamentId: string): Promise<ApiResponse<MyTournamentPermissions>> =>
    apiClient.get(`/api/v1/tournaments/${tournamentId}/my-permissions`),

  /** 自分あての招待（invited）と、担当している大会（accepted） */
  myAssignments: (): Promise<ApiResponse<StaffAssignment[]>> => apiClient.get("/api/v1/me/staff-assignments"),

  respond: (staffId: string, action: "accept" | "decline"): Promise<ApiResponse<StaffMember>> =>
    apiClient.post(`/api/v1/staff-invitations/${staffId}/${action}`),
};

/** この大会で自分にできること。画面の出し分けに使う（判定そのものはサーバーが毎回行う） */
export function useTournamentPermissions(tournamentId: string, enabled = true) {
  const { data, isError } = useQuery({
    queryKey: ["tournament-permissions", tournamentId],
    queryFn: () => staffApi.myPermissions(tournamentId),
    select: (res) => res.data,
    enabled: enabled && !!tournamentId,
  });
  const permissions = new Set(data?.permissions ?? []);
  return {
    // 取得に失敗したときは「権限なし」として扱う（画面が読み込み中のまま止まらないように）
    loaded: data !== undefined || isError,
    role: data?.role ?? "none",
    isOwner: data?.role === "organizer" || data?.role === "admin",
    can: (p: StaffPermission) => permissions.has(p),
  };
}

export function useMyStaffAssignments(enabled = true) {
  return useQuery({
    queryKey: ["staff", "mine"],
    queryFn: () => staffApi.myAssignments(),
    select: (res) => res.data,
    enabled,
  });
}
