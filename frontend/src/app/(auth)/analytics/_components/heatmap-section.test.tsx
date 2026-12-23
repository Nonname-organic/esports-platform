import { renderToStaticMarkup } from "react-dom/server";
import { useAnalyticsHeatmap } from "@/features/analytics/hooks/use-analytics";
import { useAnalyticsFilterStore } from "@/store/analytics-filter-store";
import { HeatMapSection } from "./heatmap-section";

jest.mock("@/features/analytics/hooks/use-analytics", () => ({ useAnalyticsHeatmap: jest.fn() }));
jest.mock("@/store/analytics-filter-store", () => ({ useAnalyticsFilterStore: jest.fn() }));

const mocked = jest.mocked(useAnalyticsHeatmap);
const cell = (map_name: string, agent: string) => ({ map_name, agent, win_rate: 0.5, games: 4 });

beforeEach(() =>
  mocked.mockReturnValue({
    isLoading: false,
    data: [cell("Ascent", "Jett"), cell("Ascent", "Sova"), cell("Bind", "Jett")],
  } as unknown as ReturnType<typeof useAnalyticsHeatmap>));
// サーバー描画（renderToStaticMarkup）では zustand が初期状態を返すので、選んだ条件はモックで渡す
const filters = (over: Record<string, string> = {}) =>
  jest.mocked(useAnalyticsFilterStore).mockReturnValue({
    game: "VALORANT", tournamentId: "", dateFrom: "", dateTo: "", map: "", agent: "", ...over,
  } as unknown as ReturnType<typeof useAnalyticsFilterStore>);
beforeEach(() => filters());

describe("HeatMapSection", () => {
  it("マップで絞るとその行だけ、エージェントで絞るとその列だけを出す", () => {
    filters({ map: "Ascent" });
    let html = renderToStaticMarkup(<HeatMapSection />);
    expect(html).toContain("Sova");
    expect(html).not.toContain("Bind");

    filters({ map: "", agent: "Jett" });
    html = renderToStaticMarkup(<HeatMapSection />);
    expect(html).toContain("Bind");
    expect(html).not.toContain("Sova");
  });

  it("条件に合うセルが無ければその旨を出す", () => {
    filters({ map: "Bind", agent: "Sova" });
    expect(renderToStaticMarkup(<HeatMapSection />)).toContain("条件に合うデータがありません");
  });
});
