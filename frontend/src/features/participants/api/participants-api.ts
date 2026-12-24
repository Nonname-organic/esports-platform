import { apiClient } from "@/lib/api-client";
import type { ApiResponse } from "@/types/tournament";

/** 034: 大会ごとの参加の質問（backend の services/entry_form.py と同じ形）。 */
export type QuestionKind = "text" | "long_text" | "url" | "number" | "choice" | "multi_choice" | "agree" | "rank";
export type AnswerValue = string | number | boolean | string[];
export type Answers = Record<string, AnswerValue>;

export interface Question {
  /** 新しい質問は null（保存したときにサーバーが振る） */
  id: string | null;
  scope: "team" | "member";
  answered_by: "participant" | "staff";
  kind: QuestionKind;
  label: string;
  help: string;
  required: boolean;
  choices: string[];
  visibility: "staff" | "public";
}

export interface RankPoints {
  question_id: string;
  points: Record<string, number>;
  team_cap: number | null;
}

export interface EntryForm {
  require_reading: boolean;
  questions: Question[];
  rank_points: RankPoints | null;
}

export interface EntryFormView extends EntryForm {
  style: "competitive" | "streamer";
  roster_mode: "roster" | "legacy";
  can_edit: boolean;
}

export interface ParticipantPlayer {
  entry_id: string;
  player_id: string;
  slot: "starter" | "bench";
  status: "invited" | "accepted";
  name: string;
  reading: string | null;
  riot_id: string | null;
  tracker_url: string | null;
  rank: string | null;
  twitter: string | null;
  twitch: string | null;
  discord: string | null;
  answers: Answers;
  missing: string[];
  points: number | null;
}

export interface ParticipantTeam {
  registration_id: string;
  team_id: string;
  seed: number | null;
  name: string;
  reading: string | null;
  tag: string;
  logo_url: string | null;
  status: "pending" | "approved" | "rejected" | "withdrawn" | "waitlisted";
  registered_at: string;
  checked_in_at: string | null;
  notes: string | null;
  representative: { user_id: string; username: string; discord: string | null } | null;
  answers: Answers;
  missing: string[];
  missing_count: number;
  points: number | null;
  cap: number | null;
  over_cap: boolean;
  players: ParticipantPlayer[];
  staff_members: { player_id: string; role: "coach" | "analyst"; name: string; reading: string | null; discord: string | null }[];
}

export interface ParticipantList {
  tournament: { id: string; name: string; game: string; style: "competitive" | "streamer"; status: string;
                roster_mode: string; roster_locked_at: string | null };
  form: EntryForm;
  teams: ParticipantTeam[];
  can_edit: boolean;
  can_export: boolean;
}

export interface ParticipantFilters {
  statuses?: string[];
  checkedIn?: boolean;
  unanswered?: boolean;
  overCap?: boolean;
  q?: string;
}

const t = (id: string) => `/api/v1/tournaments/${id}`;
/** 送る回答。null はその回答を消す */
export type AnswerPatch = Record<string, AnswerValue | null>;

export const participantsApi = {
  form: (tournamentId: string): Promise<ApiResponse<EntryFormView>> =>
    apiClient.get(`${t(tournamentId)}/entry-form`),

  saveForm: (tournamentId: string, form: EntryForm & { style?: string }): Promise<ApiResponse<EntryFormView>> =>
    apiClient.put(`${t(tournamentId)}/entry-form`, form),

  updateTeamAnswers: (tournamentId: string, registrationId: string, answers: AnswerPatch):
    Promise<ApiResponse<{ answers: Answers; missing: string[] }>> =>
    apiClient.put(`${t(tournamentId)}/registrations/${registrationId}/answers`, { answers }),

  /** 本人は選手名の読み方も送れる（プロフィールに保存される） */
  updateMemberAnswers: (entryId: string, answers: AnswerPatch, nameReading?: string):
    Promise<ApiResponse<{ answers: Answers; missing: string[]; points: number | null }>> =>
    apiClient.put(`/api/v1/roster-entries/${entryId}/answers`, { answers, name_reading: nameReading }),

  list: (tournamentId: string): Promise<ApiResponse<ParticipantList>> =>
    apiClient.get(`${t(tournamentId)}/participants`),

  /** CSV の URL（画面の絞り込みをそのまま渡す）。 */
  csvPath: (tournamentId: string, f: ParticipantFilters): string => {
    const qs = new URLSearchParams();
    if (f.statuses?.length) qs.set("status", f.statuses.join(","));
    if (f.checkedIn !== undefined) qs.set("checked_in", String(f.checkedIn));
    if (f.unanswered) qs.set("unanswered", "true");
    if (f.overCap) qs.set("over_cap", "true");
    if (f.q?.trim()) qs.set("q", f.q.trim());
    const s = qs.toString();
    return `${t(tournamentId)}/participants.csv${s ? `?${s}` : ""}`;
  },
};

/** 一覧の絞り込み。backend の services/participants.py の matches と同じ意味にする（CSV と画面をそろえる）。 */
export function matchesFilters(team: ParticipantTeam, f: ParticipantFilters): boolean {
  if (f.statuses?.length && !f.statuses.includes(team.status)) return false;
  if (f.checkedIn !== undefined && Boolean(team.checked_in_at) !== f.checkedIn) return false;
  if (f.unanswered && !team.missing_count) return false;
  if (f.overCap && !team.over_cap) return false;
  const needle = f.q?.trim().toLowerCase();
  if (needle) {
    const hay = [team.name, team.reading, team.tag,
      ...team.players.flatMap((p) => [p.name, p.reading, p.riot_id])];
    return hay.some((h) => (h ?? "").toLowerCase().includes(needle));
  }
  return true;
}

/** 送る回答。空にした欄も null で送り、サーバー側の回答を消す（送らない欄は今の回答のまま残る）。 */
export function answersPayload(questions: Question[], draft: Answers): AnswerPatch {
  return Object.fromEntries(questions.filter((q) => q.id).map((q) => [q.id as string, draft[q.id as string] ?? null]));
}

/** 回答の表示用の文字（複数選択は「、」でつなぐ）。 */
export function answerText(q: Pick<Question, "kind">, v: AnswerValue | undefined): string {
  if (v === undefined || v === null) return "";
  if (Array.isArray(v)) return v.join("、");
  if (typeof v === "boolean") return v ? "はい" : "";
  return String(v);
}

// 作成画面のランク制限は日本語の表記で保存されている（例: ダイヤモンド1）。backend の entry_form.to_rank と同じ
const JA_TIERS: Record<string, string> = {
  アイアン: "Iron", ブロンズ: "Bronze", シルバー: "Silver", ゴールド: "Gold", プラチナ: "Platinum",
  ダイヤモンド: "Diamond", アセンダント: "Ascendant", イモータル: "Immortal", レディアント: "Radiant",
};

export function toRank(value: unknown, ranks: string[]): string | null {
  if (typeof value !== "string" || !value) return null;
  if (ranks.includes(value)) return value;
  const m = value.trim().match(/^(\D+?)\s*([123])?$/);
  const tier = m ? JA_TIERS[m[1]] : undefined;
  if (tier === "Radiant") return "Radiant";
  return tier && m?.[2] ? `${tier} ${m[2]}` : null;
}

/** 大会のランク制限の中のランク（下限・上限が無ければその端まで）。 */
export function rankRange(restriction: Record<string, unknown> | null | undefined, ranks: string[]): string[] {
  const lo = toRank(restriction?.min_rank, ranks);
  const hi = toRank(restriction?.max_rank, ranks);
  let i = lo ? ranks.indexOf(lo) : 0;
  let j = hi ? ranks.indexOf(hi) : ranks.length - 1;
  if (i > j) [i, j] = [j, i];
  return ranks.slice(i, j + 1);
}
