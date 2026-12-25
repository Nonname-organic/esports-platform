/**
 * 034 参加者の情報の画面: 質問の編集、申請と承諾のフォーム、運営用の一覧の表示と絞り込み。
 *
 * DOM は要らないので renderToStaticMarkup で HTML にして見る（testEnvironment は node のまま）。
 * データは react-query のキャッシュに入れておき、API は呼ばない。
 */
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { VALORANT_RANKS } from "@/lib/valorant";
import type { TournamentDetail } from "@/types/tournament";
import {
  answersPayload, answerText, matchesFilters, participantsApi, rankRange, toRank,
  type EntryFormView, type ParticipantList, type ParticipantTeam, type Question,
} from "./api/participants-api";
import { AnswerFields } from "./components/answer-fields";
import { EntryFormEditor } from "./components/entry-form-editor";
import { ParticipantsView } from "./components/participants-view";
import { EntryPanel } from "@/app/(auth)/tournaments/[id]/_components/entry-panel";
import RosterInvitationsPage from "@/app/(auth)/tournaments/roster-invitations/page";

jest.mock("@/lib/api-client", () => ({ apiClient: {}, ApiError: class extends Error {} }));
jest.mock("@/hooks/use-require-auth", () => ({ useRequireAuth: () => ({ ready: true, authed: true }) }));
jest.mock("@/store/auth-store", () => ({
  useAuthStore: () => ({ isAuthenticated: true, _hasHydrated: true }),
}));
// 名簿の欄は自分で API を呼ぶ。ここではエントリー欄だけを見る
jest.mock("@/app/(auth)/tournaments/[id]/_components/roster-panel", () => ({ RosterPanel: () => null }));

const q = (over: Partial<Question>): Question => ({
  id: "q_00000001", scope: "team", answered_by: "participant", kind: "text", label: "質問", help: "",
  required: false, choices: [], visibility: "staff", ...over,
});
const AGREE = q({ id: "q_0000000a", kind: "agree", label: "ルールに同意する", required: true });
const MEMO = q({ id: "q_0000000b", kind: "long_text", label: "運営メモ", answered_by: "staff" });
const RANK = q({ id: "q_0000000c", scope: "member", kind: "rank", label: "最高ランク", required: true });
const CLIP = q({ id: "q_0000000d", scope: "member", kind: "url", label: "配信先", visibility: "public" });
const CHECKED = q({ id: "q_0000000e", scope: "member", kind: "agree", label: "ランク確認済み", answered_by: "staff" });

function render(ui: ReactElement, cache: [unknown[], unknown][]) {
  const qc = new QueryClient();
  cache.forEach(([key, data]) => qc.setQueryData(key, { data, meta: null }));
  return renderToStaticMarkup(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

// ── 純粋な関数 ────────────────────────────────────────────────────────────

const team = (over: Partial<ParticipantTeam>): ParticipantTeam => ({
  registration_id: "r1", team_id: "tm1", seed: null, name: "Alpha", reading: "あるふぁ", tag: "ALP", logo_url: null,
  status: "approved", registered_at: "2026-12-15T00:00:00Z", checked_in_at: null, notes: null,
  representative: { user_id: "u1", username: "owner1", discord: "owner#1" }, answers: {}, missing: [],
  missing_count: 0, points: null, cap: null, over_cap: false, staff_members: [],
  players: [{
    entry_id: "e1", player_id: "p1", slot: "starter", status: "accepted", name: "Ace", reading: "えーす",
    riot_id: "Ace#JP1", tracker_url: "https://tracker.gg/valorant/profile/riot/Ace%23JP1/overview", rank: "Gold 1",
    twitter: null, twitch: null, discord: null, answers: {}, missing: [], points: null,
  }],
  ...over,
});

test("絞り込みは backend と同じ意味: 状態・チェックイン・未回答・上限超え・検索（選手名と読み方も当たる）", () => {
  const t = team({});
  expect(matchesFilters(t, { statuses: ["pending"] })).toBe(false);
  expect(matchesFilters(t, { statuses: ["approved"] })).toBe(true);
  expect(matchesFilters(t, { checkedIn: true })).toBe(false);
  expect(matchesFilters(team({ checked_in_at: "2026-12-15T01:00:00Z" }), { checkedIn: true })).toBe(true);
  expect(matchesFilters(t, { unanswered: true })).toBe(false);
  expect(matchesFilters(team({ missing_count: 2 }), { unanswered: true })).toBe(true);
  expect(matchesFilters(team({ over_cap: true }), { overCap: true })).toBe(true);
  expect(matchesFilters(t, { q: "えーす" })).toBe(true);
  expect(matchesFilters(t, { q: "ace#jp1" })).toBe(true);
  expect(matchesFilters(t, { q: "bravo" })).toBe(false);
});

test("送る回答は、空にした欄も null で送る（送らない欄はサーバーで残ってしまう）", () => {
  expect(answersPayload([AGREE, q({ id: "q_00000002" })], { q_0000000a: true })).toEqual({
    q_0000000a: true, q_00000002: null,
  });
  expect(answerText(q({ kind: "multi_choice" }), ["A", "B"])).toBe("A、B");
  expect(answerText(AGREE, true)).toBe("はい");
});

test("作成画面の日本語のランク制限も範囲にできる", () => {
  expect(toRank("ダイヤモンド1", VALORANT_RANKS)).toBe("Diamond 1");
  expect(toRank("レディアント", VALORANT_RANKS)).toBe("Radiant");
  expect(rankRange({ min_rank: "ダイヤモンド1", max_rank: "イモータル3" }, VALORANT_RANKS)).toHaveLength(9);
  expect(rankRange(null, VALORANT_RANKS)).toHaveLength(25);
});

test("CSV の URL に画面の絞り込みをそのまま載せる", () => {
  expect(participantsApi.csvPath("t1", { statuses: ["approved", "pending"], unanswered: true, q: " ace " }))
    .toBe("/api/v1/tournaments/t1/participants.csv?status=approved%2Cpending&unanswered=true&q=ace");
  expect(participantsApi.csvPath("t1", {})).toBe("/api/v1/tournaments/t1/participants.csv");
});

// ── 回答欄 ────────────────────────────────────────────────────────────────

test("回答欄は形式ごとの入力を出し、必須と公開に印を付ける", () => {
  const html = renderToStaticMarkup(
    <AnswerFields idPrefix="x" value={{ q_0000000c: "Gold 1" }} onChange={() => {}}
      questions={[AGREE, RANK, CLIP, q({ id: "q_00000009", kind: "choice", label: "区分", choices: ["配信者", "競技勢"] })]} />,
  );
  expect(html).toContain('type="checkbox"');
  expect(html).toContain("Radiant");
  expect(html).toMatch(/<option value="Gold 1"[^>]*selected=""/);
  expect(html).toContain('type="url"');
  expect(html).toContain("（公開）");
  expect(html).toContain("配信者");
  expect(html.match(/class="ns-req"/g)).toHaveLength(2); // 必須は同意と最高ランク
});

// ── 質問の編集 ────────────────────────────────────────────────────────────

const tournament = { id: "t1", game: "VALORANT", rank_restriction: { min_rank: "ダイヤモンド1", max_rank: "イモータル3" } } as unknown as TournamentDetail;
const formView = (over: Partial<EntryFormView>): EntryFormView => ({
  require_reading: true, questions: [AGREE, MEMO, RANK, CLIP, CHECKED],
  rank_points: { question_id: RANK.id!, points: { "Diamond 1": 6 }, team_cap: 30 },
  style: "streamer", roster_mode: "roster", can_edit: true, ...over,
});

test("質問の編集: 質問・ポイントの表（ランク制限の範囲だけ）・上限が出る", () => {
  const html = render(<EntryFormEditor tournament={tournament} />, [[["participants", "form", "t1"], formView({})]]);
  expect(html).toContain("参加の質問");
  expect(html).toContain('value="運営メモ"');
  expect(html).toContain("ストリーマー向け");
  expect(html).toContain("Diamond 1");
  expect(html).not.toContain(">Gold 1<");
  expect(html).toContain('value="30"');
  expect(html).toContain("質問を足す（5/30）");
});

test("質問の編集: 旧方式の大会では選手への質問とポイントを使えない", () => {
  const html = render(<EntryFormEditor tournament={tournament} />,
    [[["participants", "form", "t1"], formView({ roster_mode: "legacy", questions: [AGREE], rank_points: null })]]);
  expect(html).toContain("名簿の方式に切り替えると使えます");
  expect(html).toMatch(/<option value="member" disabled="">/);
  expect(html).not.toContain("ランクのポイント");
});

// ── 申請と承諾のフォーム ──────────────────────────────────────────────────

const detail = { id: "t1", status: "registration_open", roster_mode: "roster", approval_mode: "manual",
  registration_start_at: null, registration_end_at: null } as unknown as TournamentDetail;

test("申請のフォームに、チーム名の読み方（必須の印）とチームへの質問が出る。運営の欄は出ない", () => {
  const html = render(<EntryPanel tournament={detail} />, [
    [["tournaments", "my-registration", "t1"], { registered: false }],
    [["teams", "mine"], [{ id: "tm1", name: "Alpha", tag: "ALP", name_reading: "あるふぁ" }]],
    [["participants", "form", "t1"], formView({ questions: [AGREE, MEMO, RANK] })],
  ]);
  expect(html).toContain("チーム名の読み方");
  expect(html).toContain("ルールに同意する");
  expect(html).not.toContain("運営メモ");
  expect(html).not.toContain("最高ランク"); // 選手への質問は承諾のときに聞く
});

test("申請の後: チームの回答と未回答、直せるときは「回答する」が出る", () => {
  const html = render(<EntryPanel tournament={detail} />, [
    [["tournaments", "my-registration", "t1"], {
      registered: true, registration_id: "r1", status: "pending", team_id: "tm1", team_name: "Alpha",
      answers: {}, missing: ["ルールに同意する"], can_edit_answers: true,
    }],
    [["teams", "mine"], []],
    [["participants", "form", "t1"], formView({ questions: [AGREE] })],
  ]);
  expect(html).toContain("未回答: ルールに同意する");
  expect(html).toContain("回答する");
});

test("参加する大会: 名簿の行に自分の回答と点数が出る。運営の欄は公開のものだけ。承認・辞退は無い", () => {
  const row = {
    id: "e1", tournament_id: "t1", registration_id: "r1", team_id: "tm1", player_id: "p1", default_slot: "starter",
    status: "accepted", invited_at: "2026-12-15T00:00:00Z", responded_at: null, removed_at: null, reason: null,
    tournament_name: "Streamer Cup", team_name: "Alpha", roster_locked_at: null,
    form: { require_reading: true, questions: [RANK, CLIP], rank_points: null },
    answers: { q_0000000c: "Diamond 1", q_0000000d: "https://twitch.tv/a" }, missing: [], points: 6,
  };
  const html = render(<RosterInvitationsPage />, [[["rosters", "my-invitations"], [row]], [["players", "me"], null]]);
  expect(html).not.toMatch(/参加を承認|辞退|取り下げ/);
  expect(html).toContain("未回答: 選手名の読み方");  // 読み方が要る大会で、プロフィールに読み方が無い
  expect(html).toContain("Diamond 1");
  expect(html).toContain("https://twitch.tv/a");
  expect(html).toContain("回答する");
  expect(html).toContain("ポイント");
  expect(html).not.toContain("ランク確認済み");
});

// ── 運営用の一覧 ──────────────────────────────────────────────────────────

const list = (over: Partial<ParticipantList>): ParticipantList => ({
  tournament: { id: "t1", name: "Streamer Cup", game: "VALORANT", style: "streamer", status: "registration_open",
                roster_mode: "roster", roster_locked_at: null },
  form: { require_reading: true, questions: [AGREE, MEMO, RANK, CLIP, CHECKED], rank_points: null },
  teams: [
    team({ points: 33, cap: 30, over_cap: true, missing_count: 1, answers: { q_0000000b: "支払い済み" },
           players: [{ ...team({}).players[0], answers: { q_0000000d: "https://twitch.tv/a" }, points: 11 }],
           staff_members: [{ player_id: "c1", role: "coach", name: "Coach", reading: null, discord: "coach#1" }] }),
    team({ registration_id: "r2", name: "Bravo", status: "rejected" }),
  ],
  can_edit: true, can_export: true, ...over,
});

test("一覧: チームの見出しの行の下に選手とコーチが並び、上限超えは赤く出る。却下は既定の絞り込みで隠れる", () => {
  const html = render(<ParticipantsView id="t1" />, [[["participants", "list", "t1"], list({})]]);
  expect(html).toContain("Alpha");
  expect(html).not.toContain("Bravo");
  expect(html).toContain("33 / 30 点（上限超え）");
  expect(html).toContain('class="ovr"'); // 上限超えの印（赤）
  expect(html).toContain("運営メモ（運営）");
  expect(html).toContain("支払い済み");
  expect(html).toContain("コーチ");
  expect(html).toContain('href="https://twitch.tv/a"');
  expect(html).toContain("CSV に書き出す");
  expect(html).toMatch(/<button[^>]*>却下<\/button>/);
  expect(html).toMatch(/<button[^>]*>直す<\/button>/);
  // ストリーマー向けは、読み方・配信先（公開の回答）・ポイントが Riot ID より前
  expect(html.indexOf(">配信先<")).toBeLessThan(html.indexOf(">Riot ID<"));
  expect(html.indexOf(">ポイント<")).toBeLessThan(html.indexOf(">Riot ID<"));
});

test("一覧: lineups のスタッフ（見るだけ）には直す・承認・書き出しが出ない", () => {
  const html = render(<ParticipantsView id="t1" />,
    [[["participants", "list", "t1"], list({ can_edit: false, can_export: false })]]);
  expect(html).not.toContain("CSV に書き出す");
  expect(html).not.toMatch(/<button[^>]*>直す<\/button>/);
  expect(html).not.toMatch(/<button[^>]*>承認<\/button>/);
  expect(html).not.toMatch(/<button[^>]*>却下<\/button>/);
  expect(html).not.toContain("チームの回答を直す");
});
