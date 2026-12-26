"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { UserSearch, UserPlus, ArrowRight } from "lucide-react";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import h from "@/components/night/stage-hero.module.css";
import sc from "@/components/night/scout.module.css";

/**
 * Scout ハブ — 目的が一目で分かる 2 択のみ。
 *   選手募集 (LFT) … チームを探している選手の掲示板  → /scout/lft
 *   チーム募集 (LFP) … メンバーを募集しているチームの掲示板 → /scout/lfp
 * ※ Player/Team Discovery・Recruitment Board はページとしては残す（URL直アクセス可）が、
 *   直感性を優先しハブからは外す。
 * 入口の写真は人物が写らない会場の写真にする（募集のページに人物写真は使わない）。
 */
const CARDS = [
  {
    href: "/scout/lft",
    k: "lft",
    icon: UserSearch,
    tag: "LFT · Looking For Team",
    title: "選手募集",
    desc: "チームを探している選手を見つける掲示板。",
    points: ["選手を探す・スカウトする", "選手として自分を掲載する"],
    photo: PHOTO.confetti,
    pos: "center 40%",
  },
  {
    href: "/scout/lfp",
    k: "lfp",
    icon: UserPlus,
    tag: "LFP · Looking For Players",
    title: "チーム募集",
    desc: "メンバーを募集しているチームを見つける掲示板。",
    points: ["チームを探す・応募する", "チームの募集を掲載する"],
    photo: PHOTO.arena,
    pos: "center 45%",
  },
];

export default function ScoutHomePage() {
  return (
    <>
      {/* 統計分析・大会一覧と同じ帯 */}
      <PageHero
        className={h.hero}
        img={PHOTO.players}
        imgPos="center 30%"
        eyebrow={<>SCOUT<i aria-hidden /><span>選手募集 · チーム募集</span></>}
        title="スカウト"
        titleClassName={h.head}
      >
        <p className={h.lead}>選手とチームのマッチング。目的に合わせて選んでください。</p>
        <p className={h.vert} aria-hidden>スカウト<small>SCOUT</small></p>
      </PageHero>

      <div className={`ns-pad ${sc.doors}`}>
        {CARDS.map((c) => (
          <Link key={c.href} href={c.href} className={sc.door} data-k={c.k}>
            <div className="ns-photo" style={{ "--img": `url(${c.photo})`, backgroundPosition: c.pos } as CSSProperties} />
            <div className={sc.dshade} />
            <div className="ns-grain" />
            <div className={sc.dtop}>
              <span className={sc.di}><c.icon aria-hidden /></span>
              <span className={sc.dtag}><i aria-hidden />{c.tag}</span>
            </div>
            <h2>{c.title}</h2>
            <p className={sc.dd}>{c.desc}</p>
            <ul>
              {c.points.map((p) => <li key={p}>{p}</li>)}
            </ul>
            <span className={sc.go}>開く<ArrowRight aria-hidden /></span>
          </Link>
        ))}
      </div>
    </>
  );
}
