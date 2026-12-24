"use client";

import Link from "next/link";
import { Trophy, Swords, Users, Shield, Coins } from "lucide-react";
import { useLive } from "@/features/live/provider/live-provider";
import { useCountUp } from "@/features/live/hooks/use-count-up";
import { AnimatedNumber } from "@/components/live/animated-number";
import { HeroBackgroundVideo } from "./hero-background-video";
import { FeaturedEntry } from "./featured-entry";
import s from "./hero.module.css";

/**
 * トップのヒーロー（案A NIGHT STAGE）。
 *
 * レイヤ（下 → 上）: 背景（ポスター + 動画 + 紫の色調）→ 左を暗くする影 → 光の筋 → 粒子 → 本文。
 * 本文は左にコピー・ボタン・累計の数字、右に受付中で一番人気の大会。
 * 受付中の大会が無いときは右が空き、背景の動画が見える。
 */
export function HeroSection() {
  return (
    <section className={s.hero}>
      <HeroBackgroundVideo />
      <div className={s.shade} />
      <div className="ns-beam ns-beam-1" />
      <div className="ns-beam ns-beam-2" />
      <div className="ns-grain" />

      <div className={`ns-wrap ${s.heroIn}`}>
        <div>
          <h1 className="hero-reveal">
            <span className="ns-eyebrow">COMPETITIVE TOURNAMENT PLATFORM</span>
            <span className={s.wm}>AXELIA</span>
            <span className={s.tagline}>Every Tournament. One Platform.</span>
          </h1>

          <p className={`hero-reveal hero-reveal-1 ${s.hsub}`}>
            開催する。<span className={s.c2}>参加する。</span>
            <span className={s.c3}>勝ち上がる。</span>
          </p>

          <div className={`hero-reveal hero-reveal-2 ${s.ctas}`}>
            <Link href="/tournaments" className="ns-btn ns-btn-lg">
              <Swords />
              大会を探す
            </Link>
            <Link href="/organizer/tournaments/new" className="ns-btn-ghost ns-btn-lg">
              <Trophy />
              大会を掲載する
            </Link>
          </div>

          <HeroStatistics className="hero-reveal hero-reveal-3" />
        </div>

        {/* 受付中の目玉大会（エントリー数が一番多い） */}
        <div className="hero-reveal hero-reveal-4">
          <FeaturedEntry />
        </div>
      </div>
    </section>
  );
}

/**
 * プラットフォーム累計（実データ / モックしない）。
 * 取得後に 0 → 実値へ CountUp し、以降のポーリング更新でも増分をアニメーションで加算する。
 * 数値未取得の間は同じ高さで "—" を敷き、取得後に opacity だけで差し替える（CLS 0）。
 */
function HeroStatistics({ className = "" }: { className?: string }) {
  const { totals } = useLive();
  const items = [
    { icon: Trophy, label: "開催大会", value: totals?.tournaments ?? null, prize: false, color: "var(--v2)" },
    { icon: Users, label: "登録プレイヤー", value: totals?.players ?? null, prize: false, color: "var(--teal)" },
    { icon: Shield, label: "登録チーム", value: totals?.teams ?? null, prize: false, color: "#8fb4ff" },
    { icon: Coins, label: "賞金総額", value: totals?.total_prize ?? null, prize: true, color: "var(--gold)" },
  ];

  return (
    <ul className={`${s.hstats} ${className}`}>
      {items.map(({ icon: Icon, label, value, prize, color }) => (
        <li key={label} style={{ "--c": color } as React.CSSProperties}>
          <Icon aria-hidden />
          <b style={{ opacity: value === null ? 0 : 1 }}>
            {value === null ? "—" : prize ? <PrizeCountUp value={value} /> : <AnimatedNumber value={value} durationMs={1500} />}
          </b>
          <span>{label}</span>
        </li>
      ))}
    </ul>
  );
}

/** 賞金総額のCountUp。生の金額を補間し、¥X万/億の表記でフォーマットして表示する。 */
function PrizeCountUp({ value }: { value: number }) {
  const n = useCountUp(value, 1500);
  return <span className="tabular-nums">{formatPrize(n)}</span>;
}

function formatPrize(n: number): string {
  if (n >= 100_000_000) return `¥${(n / 100_000_000).toFixed(1)}億`;
  if (n >= 10_000) return `¥${Math.round(n / 10_000).toLocaleString("ja-JP")}万`;
  return `¥${Math.round(n).toLocaleString("ja-JP")}`;
}
