/**
 * 失敗した応答のメッセージ（2026-12-24 の指摘: 大会の作成で「エラーが発生しました」としか出ず、何が悪いか分からなかった）。
 */
import { apiErrorFrom } from "./api-client";

describe("apiErrorFrom", () => {
  it("422 は欄ごとに日本語で返す", () => {
    const err = apiErrorFrom(422, {
      detail: [
        { type: "missing", loc: ["body", "name"], msg: "Field required" },
        { type: "string_too_short", loc: ["body", "name"], msg: "String should have at least 2 characters", ctx: { min_length: 2 } },
        { type: "less_than_equal", loc: ["body", "rank_points", "team_cap"], msg: "Input should be less than or equal to 100000", ctx: { le: 100000 } },
        { type: "value_error", loc: ["body"], msg: "Value error, 大会開始日は参加受付終了日より後である必要があります" },
      ],
    }, "x");
    expect(err.status).toBe(422);
    expect(err.fields).toEqual([
      { field: "name", message: "入力してください" },
      { field: "name", message: "2文字以上で入力してください" },
      { field: "rank_points.team_cap", message: "100000以下にしてください" },
      { field: "", message: "大会開始日は参加受付終了日より後である必要があります" },
    ]);
    expect(err.message).toBe("入力内容を確認してください：name：入力してください / name：2文字以上で入力してください"
      + " / rank_points.team_cap：100000以下にしてください / 大会開始日は参加受付終了日より後である必要があります");
  });

  it("サーバーの説明があればそのまま、本文が読めなければ理由と番号", () => {
    expect(apiErrorFrom(403, { type: "forbidden", title: "主催者のみ操作できます", detail: "主催者のみ操作できます" }, "x").message)
      .toBe("主催者のみ操作できます");
    expect(apiErrorFrom(400, { detail: "画像の形式が違います" }, "x").message).toBe("画像の形式が違います");
    // 止まったサーバーや nginx の HTML。以前はここが「エラーが発生しました」だけだった
    const down = apiErrorFrom(404, null, "サーバーから正しい応答がありませんでした");
    expect(down.message).toBe("サーバーから正しい応答がありませんでした（コード 404）");
    expect(down.fields).toEqual([]);
  });
});
