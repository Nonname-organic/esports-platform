/**
 * スマホのメニュー: 左のメニューと同じ分け方で、上部のナビにだけあるランキングも入る。
 */
import { menuSections } from "./mobile-menu";

jest.mock("@/lib/api-client", () => ({ apiClient: {} }));
jest.mock("@/store/auth-store", () => ({ useAuthStore: jest.fn() }));

const sections = (role: string | null, isStaff = false) =>
  menuSections(role, isStaff).map((s) => [s.title, s.items.map((i) => i.label)]);

test("ゲストには大会一覧・スカウト・ランキング・統計分析だけが出る", () => {
  expect(sections(null)).toEqual([[null, ["大会一覧", "スカウト", "ランキング", "統計分析"]]]);
});

test("選手にはアカウントの欄が付き、大会スタッフならダッシュボードだけが付く", () => {
  expect(sections("player").map(([title]) => title)).toEqual([null, "アカウント"]);
  expect(sections("player", true)[2]).toEqual(["大会スタッフ", ["ダッシュボード"]]);
});

test("主催者には主催者の欄、管理者にはさらに Admin が出る", () => {
  expect(sections("organizer")[2]).toEqual(["主催者", ["ダッシュボード", "大会を作成"]]);
  expect(sections("admin").map(([title]) => title)).toEqual([null, "アカウント", "主催者", "Admin"]);
});
