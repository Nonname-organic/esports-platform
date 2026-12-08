import { renderToStaticMarkup } from "react-dom/server";
import { useAnalyticsMapCompositions } from "@/features/analytics/hooks/use-analytics";
import { CompositionSection } from "./composition-section";

jest.mock("@/features/analytics/hooks/use-analytics", () => ({ useAnalyticsMapCompositions: jest.fn() }));

const mocked = jest.mocked(useAnalyticsMapCompositions);

describe("CompositionSection", () => {
  it("マップごとに 5 体の組み合わせと使用回数・勝率を出す", () => {
    mocked.mockReturnValue({
      isLoading: false,
      data: [{
        map_id: "m1", map_name: "Ascent", team_games: 4,
        compositions: [{ agents: ["Jett", "KAY/O", "Killjoy", "Omen", "Sova"], games: 3, wins: 2,
                         win_rate: 0.6667, pick_rate: 0.75 }],
      }],
    } as unknown as ReturnType<typeof useAnalyticsMapCompositions>);
    const html = renderToStaticMarkup(<CompositionSection />);
    expect(html).toContain("Ascent");
    expect(html).toContain("延べ 4 チーム");
    expect(html).toContain("KAY/O");
    expect(html).toContain("3 回（75%）・勝率 67%");
  });

  it("データが無ければその旨を出す", () => {
    mocked.mockReturnValue({ isLoading: false, data: [] } as unknown as ReturnType<typeof useAnalyticsMapCompositions>);
    expect(renderToStaticMarkup(<CompositionSection />)).toContain("構成のデータがありません");
  });
});
