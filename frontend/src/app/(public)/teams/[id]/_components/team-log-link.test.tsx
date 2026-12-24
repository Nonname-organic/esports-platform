/**
 * チームのページの「チームのログ」のリンク: ログを見られる管理者にだけ出す（主催者・選手には出さない）。
 *
 * DOM は要らないので renderToStaticMarkup で HTML にして見る。
 */
import { renderToStaticMarkup } from "react-dom/server";
import { TeamLogLink } from "./team-log-link";

let mockRole = "admin";
jest.mock("@/store/auth-store", () => ({
  useAuthStore: (select: (s: { user: { role: string } }) => unknown) => select({ user: { role: mockRole } }),
}));

test.each([
  ["admin", true],
  ["organizer", false],
  ["player", false],
])("%s にリンクを出すか: %s", (role, shown) => {
  mockRole = role;
  expect(renderToStaticMarkup(<TeamLogLink id="t1" />).includes("チームのログ")).toBe(shown);
});
