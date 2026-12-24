/**
 * チームのページの「チームのログ」のリンク: 管理者と主催者のうち、ログを読めた人にだけ出す。
 * 主催者でも、このチームが申請した大会の主催者でなければ API が 403 を返すので、リンクは出ない。
 *
 * DOM は要らないので renderToStaticMarkup で HTML にして見る。ログはキャッシュに入れておき、API は呼ばない
 * （サーバーの描画ではクエリは取りに行かず、キャッシュが無ければ「まだ読めていない」のまま）。
 */
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TeamLogLink } from "./team-log-link";

jest.mock("@/lib/api-client", () => ({ apiClient: {} }));
let mockRole = "organizer";
jest.mock("@/store/auth-store", () => ({
  useAuthStore: (select: (s: { user: { role: string } }) => unknown) => select({ user: { role: mockRole } }),
}));

function render(logRead: boolean) {
  const qc = new QueryClient();
  if (logRead) qc.setQueryData(["audit", "team", "t1"], { data: [], meta: null });
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <TeamLogLink id="t1" />
    </QueryClientProvider>,
  );
}

test("ログを読めた管理者と主催者にだけリンクが出る", () => {
  mockRole = "organizer";
  expect(render(true)).toContain("チームのログ");
  mockRole = "admin";
  expect(render(true)).toContain("チームのログ");
});

test("ログを読めていない主催者と、選手には出さない", () => {
  mockRole = "organizer";
  expect(render(false)).toBe("");
  mockRole = "player";
  expect(render(true)).toBe("");
});
