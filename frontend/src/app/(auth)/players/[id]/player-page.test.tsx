/**
 * 選手ページが API（GET /players/{id} = backend の PlayerPublicSchema）の項目名で描画することを確かめる。
 * 以前は API に無い display_name / role を読んでいて、ブラウザの題名が「undefined | AXELIA」、
 * メインロールが「—」になっていた。所属チームは API が返していなかった（backend 側で修正）。
 *
 * DOM は要らないので renderToStaticMarkup で HTML にして見る（testEnvironment は node のまま）。
 */
import { renderToStaticMarkup } from "react-dom/server";
import { serverFetch } from "@/lib/api-client";
import type { Player } from "@/types/player";
import { generateMetadata } from "./page";
import { PlayerOverview } from "./_components/PlayerOverview";

jest.mock("@/lib/api-client", () => ({ serverFetch: jest.fn() }));
jest.mock("@/features/career/hooks/use-career", () => ({
  usePlayerCareer: () => ({ data: undefined, isLoading: false }),
}));
// 下のカードはそれぞれ自分で API を呼ぶ。ここでは基本情報の欄だけを見るので描画しない
jest.mock("./_components/player-rank-card", () => ({ PlayerRankCard: () => null }));
jest.mock("@/components/player-profile/ai-analysis-card", () => ({ AiAnalysisCard: () => null }));
jest.mock("@/components/player-profile/career-statistics-card", () => ({ CareerStatisticsCard: () => null }));
jest.mock("@/components/player-profile/agent-pool-card", () => ({ AgentPoolCard: () => null }));
jest.mock("@/components/player-profile/map-performance-card", () => ({ MapPerformanceCard: () => null }));
jest.mock("@/components/player-profile/tournament-history-card", () => ({ TournamentHistoryCard: () => null }));

/** API が返す形そのまま（backend tests/api/test_players.py と同じ項目）。 */
const player: Player = {
  id: "p-1",
  in_game_name: "ProAim#JP1",
  riot_id: "ProAim#JP1",
  riot_gamename: "ProAim",
  riot_tagline: "JP1",
  game: "VALORANT",
  rank: null,
  main_role: "Duelist",
  sub_roles: [],
  agent_pool: ["Jett"],
  region: "JP",
  nationality: null,
  bio: null,
  twitter_handle: null,
  twitch_handle: null,
  stats_public: true,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  username: "proaim",
  avatar_url: null,
  team_id: "t-1",
  team_name: "Alpha",
  tracker_url: "https://tracker.gg/valorant/profile/riot/ProAim%23JP1/overview",
};

test("題名は in_game_name、説明に所属チーム", async () => {
  jest.mocked(serverFetch).mockResolvedValue({ data: player, meta: null });
  const meta = await generateMetadata({ params: Promise.resolve({ id: player.id }) });
  expect(meta.title).toBe("ProAim#JP1");
  expect(meta.description).toBe("VALORANT プレイヤー — Alpha");
});

test("基本情報に所属チーム（チームページへのリンク）とメインロール", () => {
  const html = renderToStaticMarkup(<PlayerOverview player={player} playerId={player.id} />);
  expect(html).toContain('href="/teams/t-1"');
  expect(html).toContain(">Alpha<");
  expect(html).not.toContain("フリー");
  expect(html).toContain(">Duelist<");
});

test("Tracker のリンクは API が返したときだけ、別タブで開く", () => {
  const html = renderToStaticMarkup(<PlayerOverview player={player} playerId={player.id} />);
  expect(html).toContain(`href="${player.tracker_url}"`);
  expect(html).toContain('rel="noopener noreferrer"');
  expect(html).toContain("Tracker で戦績を見る");

  const noTag = renderToStaticMarkup(<PlayerOverview player={{ ...player, tracker_url: null }} playerId={player.id} />);
  expect(noTag).not.toContain("tracker.gg");
});
