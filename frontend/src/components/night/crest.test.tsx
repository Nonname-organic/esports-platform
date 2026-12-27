/**
 * チームの紋章・選手のメダル: 同じ ID ならいつも同じ形・模様・色になり、タグは切らずに全部入る。
 * 期待値はデザイン案（ランキング案1）で描いた見本のチームと同じ。
 */
import { renderToStaticMarkup } from "react-dom/server";
import { crestLook, PlayerMedal, TeamCrest, teamColor } from "./crest";

test.each([
  ["t-crv-99", "shield", "#ff4d6d"],
  ["t-noc-15", "hex", "#5b6bff"],
  ["t-aur-17", "crown", "#2dd4bf"],
])("%s は %s・%s", (id, shape, color) => {
  expect(crestLook(id).shape).toBe(shape);
  expect(teamColor(id)).toBe(color);
  expect(crestLook(id)).toEqual(crestLook(id));
});

test("模様も ID で決まる", () => {
  expect(crestLook("t-crv-99").pattern).toBe("dots");
});

test("長いタグも切らずに入れる", () => {
  const html = renderToStaticMarkup(<TeamCrest teamId="t1" tag="axeliacup" />);
  expect(html).toContain(">AXELIACUP</text>");
});

test("ロゴがあれば文字の代わりにロゴを出す", () => {
  const html = renderToStaticMarkup(<TeamCrest teamId="t1" tag="AX" logo="https://example.com/a.png" />);
  expect(html).toContain('href="https://example.com/a.png"');
  expect(html).not.toContain("</text>");
});

test("メダルは名前の頭 2 文字（絵文字も割らない）", () => {
  expect(renderToStaticMarkup(<PlayerMedal playerId="p1" name="Kuro" tierColor="#fff" />)).toContain(">Ku</text>");
  expect(renderToStaticMarkup(<PlayerMedal playerId="p1" name="😀Ken" tierColor="#fff" />)).toContain(">😀K</text>");
});

test("同じ画面に何個あっても SVG の id がぶつからない", () => {
  const html = renderToStaticMarkup(<><TeamCrest teamId="a" tag="A1" /><TeamCrest teamId="b" tag="B1" /></>);
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  expect(new Set(ids).size).toBe(ids.length);
});
