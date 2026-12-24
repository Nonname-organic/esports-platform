// SSR + CSR ハイブリッド:
// Server Component でブラケット初期データを取得し props として渡す
// Client Component (BracketView + useBracket) が 30秒ポーリングで自動更新

import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { serverFetch } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { PHOTO } from "@/components/night/photos";
import pf from "@/components/night/profile.module.css";
import b from "@/components/night/bracket.module.css";
import { BracketPageClient } from "./_components/bracket-page-client";
import { themeFromRules } from "@/features/tournaments/components/bracket/theme";
import type { ApiResponse, BracketResponse, BracketTheme, TournamentDetail } from "@/types/tournament";

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  try {
    const res = await serverFetch<ApiResponse<TournamentDetail>>(
      `/api/v1/tournaments/${id}`,
      undefined,
      { cache: "no-store" },
    );
    return { title: `${res.data.name} - ブラケット` };
  } catch {
    return { title: "ブラケット" };
  }
}

export default async function BracketPage({ params }: Props) {
  const { id } = await params;

  // ブラケットデータ: SSR で初期データを取得（ハイドレーション後は 30秒ポーリング）
  let initialBracket: BracketResponse | null = null;
  let tournamentName = "大会";
  let theme: BracketTheme | null = null;

  try {
    const [bracketRes, tournamentRes] = await Promise.allSettled([
      serverFetch<ApiResponse<BracketResponse>>(
        `/api/v1/tournaments/${id}/bracket`,
        undefined,
        { cache: "no-store" },
      ),
      serverFetch<ApiResponse<TournamentDetail>>(
        `/api/v1/tournaments/${id}`,
        undefined,
        { next: { revalidate: 60 } },
      ),
    ]);

    if (bracketRes.status === "fulfilled") {
      initialBracket = bracketRes.value.data;
    } else if (
      bracketRes.status === "rejected" &&
      bracketRes.reason &&
      typeof bracketRes.reason === "object" &&
      "status" in bracketRes.reason &&
      (bracketRes.reason as { status: number }).status === 404
    ) {
      notFound();
    }

    if (tournamentRes.status === "fulfilled") {
      tournamentName = tournamentRes.value.data.name;
      theme = themeFromRules(tournamentRes.value.data.rules);
    }
  } catch {
    notFound();
  }

  return (
    <>
      {/* 帯（紙吹雪の客席の写真）とパンくずリスト・大会名 */}
      <section className={cn("ns-phero", pf.heroTop, b.top)} style={{ "--ph": "330px" } as CSSProperties}>
        <div className="ns-photo" style={{ "--img": `url(${PHOTO.confetti})`, "--pos": "center 45%" } as CSSProperties} />
        <div className="ns-phero-shade" />
        <div className="ns-grain" />
        <div className="ns-pad ns-phero-in">
          <div className={b.bhd}>
            <nav aria-label="パンくずリスト" className="ns-crumb">
              <Link href="/tournaments">大会一覧</Link>
              <ChevronRight aria-hidden />
              <Link href={`/tournaments/${id}`} className="min-w-0 shrink truncate">{tournamentName}</Link>
              <ChevronRight aria-hidden />
              <span aria-current="page">ブラケット</span>
            </nav>
            <h1>{tournamentName}</h1>
            <p className={b.au}><i aria-hidden />30秒ごとに自動更新</p>
          </div>
        </div>
      </section>

      {/* SSRの初期データ + CSRポーリングで最新化するクライアントコンポーネント */}
      <div className={cn("ns-pad", b.bwrap)}>
        <BracketPageClient tournamentId={id} initialBracket={initialBracket} theme={theme} />
      </div>
    </>
  );
}
