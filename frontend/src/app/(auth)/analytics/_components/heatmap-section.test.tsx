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
    game: "VALORANT", tournamentId: "", heatMap: "", heatAgent: "", ...over,
  } as unknown as ReturnType<typeof useAnalyticsFilterStore>);
beforeEach(() => filters());

describe("HeatMapSection", () => {
  it("マップで絞るとその行だけ、エージェントで絞るとその列だけを出す", () => {
    filters({ heatMap: "Ascent" });
    let html = renderToStaticMarkup(<HeatMapSection />);
    expect(html).toContain('title="Ascent × Sova');
    expect(html).not.toContain('title="Bind × ');

    filters({ heatAgent: "Jett" });
    html = renderToStaticMarkup(<HeatMapSection />);
    expect(html).toContain('title="Bind × Jett');
    expect(html).not.toContain("× Sova");
  });

  it("見出しに自分の絞り込みを持ち、選択肢は絞り込む前のヒートマップに出てくるもの", () => {
    filters({ heatMap: "Ascent" });
    const html = renderToStaticMarkup(<HeatMapSection />);
    expect(html).toContain('aria-label="ヒートマップをマップで絞り込む"');
    expect(html).toContain('<option value="Bind">Bind</option>');
    expect(html).toContain('<option value="Sova">Sova</option>');
  });

  it("条件に合うセルが無ければその旨を出す", () => {
    filters({ heatMap: "Bind", heatAgent: "Sova" });
    expect(renderToStaticMarkup(<HeatMapSection />)).toContain("条件に合うデータがありません");
  });
});
