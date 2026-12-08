import { DEFAULT_COLORS, exportPalette, themeForSave, themeFromRules, themeVars } from "./theme";

describe("bracket theme", () => {
  it("keeps the previous PNG colors when no theme is set", () => {
    expect(exportPalette(null)).toEqual({
      card: "#0f172a",
      cardBorder: "rgba(255,255,255,0.12)",
      header: "rgba(255,255,255,0.04)",
      label: "#94a3b8",
      text: "#e2e8f0",
      textDim: "#64748b",
      winner: "#ffffff",
      winnerBg: "rgba(37,99,235,0.18)",
      accent: "#2563eb",
      line: "rgba(255,255,255,0.18)",
      stream: "#ef4444",
    });
  });

  it("uses the organizer's colors in the PNG", () => {
    const p = exportPalette({
      card_color: "#ffffff", text_color: "#000000", accent_color: "#ff4655", line_color: "#123456",
    });
    expect(p.card).toBe("#ffffff");
    expect(p.text).toBe("#000000");
    expect(p.winnerBg).toBe("rgba(255,70,85,0.18)");
    expect(p.line).toBe("#123456");
  });

  it("treats a missing or empty theme as no theme", () => {
    expect(themeFromRules(null)).toBeNull();
    expect(themeFromRules({ bracket_theme: null })).toBeNull();
    expect(themeFromRules({ bracket_theme: { title: "" } })).toBeNull();
    expect(themeFromRules({ bracket_theme: { title: "CUP" } })).toEqual({ title: "CUP" });
  });

  it("sets CSS variables only for what the organizer chose", () => {
    expect(themeVars(null)).toEqual({});
    // 背景画像だけでもラウンド名が読めるよう、カードの地を敷く
    expect(themeVars({ background_url: "/api/v1/upload/x.png" })).toEqual({ "--bk-card": "#0f172a" });
    expect(themeVars({ accent_color: "#ff4655" })).toEqual({
      "--bk-accent": "#ff4655",
      "--bk-accent-bg": "rgba(255,70,85,0.12)",
    });
  });

  it("saves only what differs from the defaults", () => {
    const blank = { background_url: "", logo_url: "", title: "  ", ...DEFAULT_COLORS };
    expect(themeForSave(blank)).toBeNull();
    expect(themeForSave({ ...blank, title: " CUP ", accent_color: "#ff4655" }))
      .toEqual({ title: "CUP", accent_color: "#ff4655" });
  });
});
