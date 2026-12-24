import type { Metadata } from "next";
import { Archivo, Zen_Kaku_Gothic_New } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { DemoBanner } from "@/components/demo-banner";
import { SITE_URL } from "@/lib/site";

// 案A NIGHT STAGE の書体: 和文は Zen Kaku Gothic New、英数字の見出しと数字は Archivo（幅の軸も使う）。
// 和文は先読みしない: 先読みすると数十ファイル分の Link ヘッダー（約6KB）が付き、
// nginx の既定の上限（4KB）を超えて 502 になる。使った文字の分だけ後から読み込まれる。
const jp = Zen_Kaku_Gothic_New({
  weight: ["400", "500", "700", "900"],
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-jp",
});
const en = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  display: "swap",
  variable: "--font-en",
});

export const metadata: Metadata = {
  title: {
    default: "AXELIA | VALORANT大会プラットフォーム",
    template: "%s | AXELIA",
  },
  description:
    "VALORANT大会のエントリー・ブラケット生成・スコア管理・統計分析を一元化するプラットフォーム",
  keywords: ["eスポーツ", "大会", "VALORANT", "ヴァロラント", "ゲーム大会"],
  // OGP と canonical が相対パスを解決するための基点。
  metadataBase: new URL(SITE_URL),
  // robots と canonical はここに置かない。ルートに書くと全ページへ降りてきて、
  // /terms や /privacy の canonical までトップを指し（重複扱いになる）、
  // robots.txt で弾いているページにまで index を主張することになる。
  // 公開する3ページだけが自分の metadata で宣言する。
  openGraph: {
    type: "website",
    siteName: "AXELIA",
    locale: "ja_JP",
    url: "/",
    title: "AXELIA | VALORANT大会プラットフォーム",
    description:
      "VALORANT大会のエントリー・ブラケット生成・スコア管理・統計分析を一元化するプラットフォーム。現在はデモ環境として公開しており、運営による大会の募集・開催は行っていません。",
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // 書体の変数は html に置く: globals.css の :root（--jp / --en）がここから読むため
    <html lang="ja" className={`dark ${jp.variable} ${en.variable}`}>
      <body className="font-sans antialiased">
        <Providers>
          <DemoBanner />
          <Header />
          <main className="min-h-[calc(100vh-var(--hh))]">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
