import { renderToStaticMarkup } from "react-dom/server";
import { MapAgentFilter } from "./map-agent-filter";

describe("MapAgentFilter", () => {
  it("名前順に重複なく並べ、一覧に無くなった選択もそのまま見せる", () => {
    const html = renderToStaticMarkup(
      <MapAgentFilter label="構成" maps={["Bind", "Ascent", "Bind"]} agents={["Sova", "Jett"]}
        map="" agent="Yoru" onMap={() => {}} onAgent={() => {}} />,
    );
    expect(html).toContain('aria-label="構成をマップで絞り込む"');
    expect(html.match(/>Bind</g)).toHaveLength(1);
    expect(html.indexOf(">Ascent<")).toBeLessThan(html.indexOf(">Bind<"));
    expect(html.indexOf(">Jett<")).toBeLessThan(html.indexOf(">Sova<"));
    expect(html).toMatch(/<option value="Yoru" selected="">Yoru<\/option>/);
  });
});
