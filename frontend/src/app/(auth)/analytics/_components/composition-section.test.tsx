import { renderToStaticMarkup } from "react-dom/server";
import { useAnalyticsMapCompositions } from "@/features/analytics/hooks/use-analytics";
import { useAnalyticsFilterStore } from "@/store/analytics-filter-store";
import { CompositionSection } from "./composition-section";

jest.mock("@/features/analytics/hooks/use-analytics", () => ({ useAnalyticsMapCompositions: jest.fn() }));
jest.mock("@/store/analytics-filter-store", () => ({ useAnalyticsFilterStore: jest.fn() }));

const mocked = jest.mocked(useAnalyticsMapCompositions);
const onMap = (map_id: string, map_name: string) => ({
  map_id, map_name, team_games: 2,
  compositions: [{ agents: ["Jett", "KAY/O", "Killjoy", "Omen", "Sova"], games: 2, wins: 1, win_rate: 0.5, pick_rate: 1 }],
});

// サーバー描画（renderToStaticMarkup）では zustand が初期状態を返すので、選んだ条件はモックで渡す
const filters = (over: Record<string, string> = {}) =>
  jest.mocked(useAnalyticsFilterStore).mockReturnValue({
    game: "VALORANT", tournamentId: "", dateFrom: "", dateTo: "", map: "", agent: "", ...over,
  } as unknown as ReturnType<typeof useAnalyticsFilterStore>);
beforeEach(() => filters());

describe("CompositionSection", () => {
  it("マップを選ぶとそのマップだけを出し、エージェントはサーバーに渡して絞る", () => {
    mocked.mockReturnValue({ isLoading: false, data: [onMap("m1", "Ascent"), onMap("m2", "Bind")] } as unknown as
      ReturnType<typeof useAnalyticsMapCompositions>);
    filters({ map: "Bind", agent: "Jett" });
    const html = renderToStaticMarkup(<CompositionSection />);
    expect(html).toContain("Bind");
    expect(html).not.toContain("Ascent");
    expect(html).toContain("Jett を含むものだけ");
    expect(mocked).toHaveBeenLastCalledWith(expect.objectContaining({ agent: "Jett" }));
  });

  it("条件に合う構成が無ければその旨を出す", () => {
    mocked.mockReturnValue({ isLoading: false, data: [onMap("m1", "Ascent")] } as unknown as
      ReturnType<typeof useAnalyticsMapCompositions>);
    filters({ map: "Bind" });
    expect(renderToStaticMarkup(<CompositionSection />)).toContain("条件に合う構成がありません");
  });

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
