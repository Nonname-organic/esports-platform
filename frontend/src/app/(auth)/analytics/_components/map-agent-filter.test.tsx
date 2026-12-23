import { renderToStaticMarkup } from "react-dom/server";
import { useAnalyticsAgents, useAnalyticsWinRate } from "@/features/analytics/hooks/use-analytics";
import { useAnalyticsFilterStore } from "@/store/analytics-filter-store";
import { MapAgentFilter } from "./map-agent-filter";

jest.mock("@/features/analytics/hooks/use-analytics", () => ({
  useAnalyticsWinRate: jest.fn(),
  useAnalyticsAgents: jest.fn(),
}));
jest.mock("@/store/analytics-filter-store", () => ({ useAnalyticsFilterStore: jest.fn() }));

// サーバー描画（renderToStaticMarkup）では zustand が初期状態を返すので、選んだ条件はモックで渡す
const filters = (over: Record<string, string> = {}) =>
  jest.mocked(useAnalyticsFilterStore).mockReturnValue({
    game: "VALORANT", tournamentId: "", dateFrom: "", dateTo: "", map: "", agent: "", ...over,
  } as unknown as ReturnType<typeof useAnalyticsFilterStore>);
beforeEach(() => filters());

describe("MapAgentFilter", () => {
  it("今の条件にあるマップとエージェントを名前順に並べ、一覧に無くなった選択もそのまま見せる", () => {
    jest.mocked(useAnalyticsWinRate).mockReturnValue({
      data: { by_map: [{ map_name: "Bind" }, { map_name: "Ascent" }] },
    } as unknown as ReturnType<typeof useAnalyticsWinRate>);
    jest.mocked(useAnalyticsAgents).mockReturnValue({
      data: [{ agent: "Sova" }, { agent: "Jett" }],
    } as unknown as ReturnType<typeof useAnalyticsAgents>);
    filters({ agent: "Yoru" });

    const html = renderToStaticMarkup(<MapAgentFilter />);
    expect(html.indexOf(">Ascent<")).toBeLessThan(html.indexOf(">Bind<"));
    expect(html.indexOf(">Jett<")).toBeLessThan(html.indexOf(">Sova<"));
    expect(html).toMatch(/<option value="Yoru" selected="">Yoru<\/option>/);
  });
});
