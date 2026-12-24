/**
 * マップの写真の代わりに描く色（光の色 / 下地の色）。
 * マップ名から毎回同じ組を選ぶ（公式のマップ画像は使わない。Riot の規約の確認待ち）。
 */
const MAP_TONES: Array<[string, string]> = [
  ["#8a5cff", "#2b1e63"], ["#f59e0b", "#3a2412"], ["#2dd4bf", "#0f2f33"],
  ["#ff6fb5", "#3a1430"], ["#fb7185", "#3a1520"], ["#60a5fa", "#132544"],
];

export function mapTone(name: string | null | undefined): [string, string] {
  let h = 0;
  for (const ch of name ?? "") h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return MAP_TONES[h % MAP_TONES.length];
}
