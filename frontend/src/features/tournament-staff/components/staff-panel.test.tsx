/**
 * 大会スタッフの画面: 主催者だけが招待・権限の切り替え・外すを持ち、スタッフは一覧を見て自分だけやめられる。
 * ダッシュボードには招待（承諾・辞退）と担当している大会が出る。
 *
 * DOM は要らないので renderToStaticMarkup で HTML にして見る（testEnvironment は node のまま）。
 * 一覧はキャッシュに入れておき、API は呼ばない。
 */
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { StaffAssignment, StaffMember } from "../api/staff-api";
import { StaffDashboardSection } from "./staff-dashboard";
import { StaffPanel } from "./staff-panel";

jest.mock("@/lib/api-client", () => ({ apiClient: {} }));
// サーバーの描画は zustand の初期値を読むので、ログイン中の人はストアごと差し替える
const mockUser = { id: "u-alice" };
jest.mock("@/store/auth-store", () => ({
  useAuthStore: (select: (s: { user: { id: string } }) => unknown) => select({ user: mockUser }),
}));

const member = (over: Partial<StaffMember>): StaffMember => ({
  id: "s1", tournament_id: "t1", user_id: "u-alice", username: "alice", avatar_url: null, status: "accepted",
  permissions: ["matches"], created_at: "2026-12-09T00:00:00Z", responded_at: null, ...over,
});
const list = [member({}), member({ id: "s2", user_id: "u-bob", username: "bob", status: "invited" })];

function render(ui: ReactElement, key: unknown[], data: unknown) {
  const qc = new QueryClient();
  qc.setQueryData(key, { data, meta: null });
  return renderToStaticMarkup(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

test("主催者には招待の欄と、権限の切り替え・外す・招待の取り消しが出る", () => {
  const html = render(<StaffPanel tournamentId="t1" isOwner />, ["tournament-staff", "t1"], list);
  expect(html).toContain("スタッフを招待");
  expect(html).toContain("外す");
  expect(html).toContain("招待を取り消す");
  expect(html).toContain('aria-pressed="true"');
});

test("スタッフは一覧を見るだけで、やめるボタンは自分の行にだけ出る", () => {
  const html = render(<StaffPanel tournamentId="t1" isOwner={false} />, ["tournament-staff", "t1"], list);
  expect(html).not.toContain("スタッフを招待");
  expect(html).not.toContain("aria-pressed");
  expect(html.match(/スタッフをやめる/g)).toHaveLength(1);
  expect(html).toContain("試合の運営");
});

test("ダッシュボードに招待（承諾・辞退）と担当している大会が出る", () => {
  const rows: StaffAssignment[] = [
    { ...member({ status: "invited", permissions: ["matches", "status"] }), tournament_name: "Cup A",
      tournament_status: "registration_open", game: "VALORANT" },
    { ...member({ id: "s3", tournament_id: "t2" }), tournament_name: "Cup B", tournament_status: "ongoing", game: "VALORANT" },
  ];
  const html = render(<StaffDashboardSection />, ["staff", "mine"], rows);
  expect(html).toContain("大会スタッフの招待");
  expect(html).toContain("Cup A");
  expect(html).toContain("試合の運営・大会の状態の変更");
  expect(html).toContain("承諾");
  expect(html).toContain("辞退");
  expect(html).toContain('href="/organizer/tournaments/t2"');
});

test("招待も担当も無ければダッシュボードには何も出さない", () => {
  expect(render(<StaffDashboardSection />, ["staff", "mine"], [])).toBe("");
});
