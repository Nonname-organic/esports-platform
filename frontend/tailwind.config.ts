import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/features/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // ブランドカラー（案A NIGHT STAGE の紫。500 はグラデーションの始点 #8A5CFF、300 は文字用の --v2）
        brand: {
          50: "#f4f1ff",
          100: "#eae4ff",
          200: "#d7ccff",
          300: "#b9a8ff",
          400: "#9d85ff",
          500: "#8a5cff",
          600: "#7446ff",
          700: "#5b34d6",
          800: "#4527a8",
          900: "#2e1b70",
        },
        // 中間色の slate は案A の紫寄りの暗色に置き換える（明るさは元の slate とほぼ同じ。まだ作り替えていない画面も色をそろえるため）
        slate: {
          50: "#f7f6fd",
          100: "#f0eefa",
          200: "#e2dff2",
          300: "#cbc6e2",
          400: "#9893b4",
          500: "#66617f",
          600: "#48445e",
          700: "#332f47",
          800: "#1d1a2e",
          900: "#110f1d",
          950: "#0a0914",
        },
        // VALORANT レッド
        valorant: "#ff4655",
        // LoL ゴールド
        lol: "#c89b3c",
        // Apex ブルー
        apex: "#00b4d8",
      },
      // 既定の不透明度は 5 刻みで 3・8・12 が無く、bg-white/3・border-white/8 などが CSS を生成しなかった
      opacity: {
        3: "0.03",
        8: "0.08",
        12: "0.12",
      },
      fontFamily: {
        sans: ["var(--font-jp)", "system-ui", "sans-serif"],
        en: ["var(--font-en)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      // shadcn/ui 変数
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "score-pulse": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.5", transform: "scale(1.05)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "score-pulse": "score-pulse 0.5s ease-in-out",
      },
    },
  },
  plugins: [],
};

export default config;
