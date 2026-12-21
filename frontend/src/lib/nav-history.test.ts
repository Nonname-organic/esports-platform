import { labelOf, previousOf, visit } from "./nav-history";

const walk = (...urls: string[]) => urls.reduce<string[]>((s, u) => visit(s, u), []);

describe("前の画面に戻る（nav-history）", () => {
  test("マイチーム → メンバー管理 → 編集 → 公開ページ: タブの行き来では戻り先がマイチームのまま", () => {
    const s = walk("/teams", "/teams/t1/members", "/teams/t1/edit", "/teams/t1");
    expect(s).toEqual(["/teams", "/teams/t1"]);
    expect(previousOf(s, "/teams/t1")).toBe("/teams");
  });

  test("戻った先では、その画面の戻り先が元のまま（行ったり来たりで伸びない）", () => {
    let s = walk("/rankings", "/teams/t1", "/players/p1");
    expect(previousOf(s, "/players/p1")).toBe("/teams/t1");
    s = visit(s, "/teams/t1");
    expect(s).toEqual(["/rankings", "/teams/t1"]);
    expect(previousOf(s, "/teams/t1")).toBe("/rankings");
  });

  test("作成のフォームは戻り先にしない。クエリは覚え、同じ画面のクエリ違いは置き換える", () => {
    const s = walk("/teams", "/scout/lfp/new", "/scout/lfp/l1");
    expect(previousOf(s, "/scout/lfp/l1")).toBe("/teams");
    const q = walk("/scout?tab=lfp", "/scout?tab=players", "/scout/lfp/l1");
    expect(q).toEqual(["/scout?tab=players", "/scout/lfp/l1"]);
  });

  test("まだ覚えていない画面（トラッカーより先に読む）でも同じ戻り先になる", () => {
    const s = walk("/settings");
    expect(previousOf(s, "/teams/invitations")).toBe("/settings");
    expect(previousOf(visit(s, "/teams/invitations"), "/teams/invitations")).toBe("/settings");
  });

  test("履歴が無い・ログインや外部の URL は戻り先にしない", () => {
    expect(previousOf([], "/teams/t1")).toBeNull();
    expect(walk("/login", "/teams/t1")).toEqual(["/teams/t1"]);
    expect(walk("//evil.example", "/teams/t1")).toEqual(["/teams/t1"]);
  });

  test("戻り先の名前", () => {
    expect(labelOf("/teams")).toBe("マイチーム");
    expect(labelOf("/teams/t1/members")).toBe("メンバー管理");
    expect(labelOf("/scout?tab=lfp")).toBe("スカウト");
    expect(labelOf("/tournaments/roster-invitations")).toBe("参加する大会");
    expect(labelOf("/unknown/page")).toBe("前の画面");
  });
});
