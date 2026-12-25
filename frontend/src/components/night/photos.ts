/**
 * ページ上部の帯に敷く写真（Unsplash License：無料・商用可・クレジット不要）。
 * 幅1600pxに縮小し、看板・ロゴ・画面の文字が読めないよう全体を軽くぼかしてある。
 * 主催者やチームのバナーがあるページではそちらを優先し、無いときにこれを出す。
 * 元の写真（images.unsplash.com の ID）は各行のコメントのとおり。
 */
export const PHOTO = {
  stage: "/photos/stage.jpg", // photo-1610900603480-c0a85ac8e315 青いライトの会場
  venue: "/photos/venue.jpg", // photo-1761727799924-ec68d218df5e バルーンのある会場
  confetti: "/photos/confetti.jpg", // photo-1762788109986-8dcd959eeccb 紙吹雪の客席
  arena: "/photos/arena.jpg", // photo-1770067665792-9975acdec4fb アリーナの照明
  players: "/photos/players.jpg", // photo-1560419284-6c2d2b5e0483 ヘッドセットの選手たち
} as const;
