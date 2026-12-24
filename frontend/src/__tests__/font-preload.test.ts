import { readFileSync } from "fs";
import { join } from "path";

// 和文フォントを先読みすると Link ヘッダーが約6KBになり、nginx が 502 を返す（2026-12-25 にテスト環境で発生）
test("和文フォントは先読みしない", () => {
  const src = readFileSync(join(__dirname, "../app/layout.tsx"), "utf8");
  const start = src.indexOf("Zen_Kaku_Gothic_New({");
  expect(start).toBeGreaterThan(-1);
  expect(src.slice(start, src.indexOf("});", start))).toContain("preload: false");
});
