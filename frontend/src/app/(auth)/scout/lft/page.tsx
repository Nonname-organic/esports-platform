"use client";

import { useState } from "react";
import { rankColor } from "@/lib/valorant";
import Link from "next/link";
import { ChevronRight, Plus, Clock, MapPin, Search } from "lucide-react";
import { useLFTList } from "@/features/lft/hooks/use-lft";
import { useAuthStore } from "@/store/auth-store";
import { cn } from "@/lib/utils";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import sc from "@/components/night/scout.module.css";
import type { LFTPost } from "@/features/lft/api/lft-api";
import { ROLES, RANKS, REGIONS } from "./_components/lft-form";
import { ScoutFilterBar, type ScoutStatusOption } from "../_components/scout-filter-bar";


const STATUS_LABEL: Record<string, string> = {
  open: "募集中",
  negotiating: "交渉中",
  closed: "募集停止",
};

const EXP_LABEL: Record<string, string> = {
  none: "大会未経験", some: "大会経験少", many: "大会経験多",
};

// フィルタピル配色はカードバッジ(STATUS_LABEL)と同系統
const FILTER_STATUSES: ScoutStatusOption[] = [
  { value: "", label: "すべて" },
  { value: "open", label: "募集中", color: "#34d399" },
  { value: "negotiating", label: "交渉中", color: "#facc15" },
  { value: "closed", label: "募集停止", color: "#94a3b8" },
];

export default function LFTListPage() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [filterRole, setFilterRole] = useState("");
  const [filterRegion, setFilterRegion] = useState("");
  const [filterRankMin, setFilterRankMin] = useState("");
  const [filterRankMax, setFilterRankMax] = useState("");
  const [filterStatus, setFilterStatus] = useState("open");

  const { data: posts, isLoading } = useLFTList({
    status: filterStatus || undefined,
    region: filterRegion || undefined,
    role: filterRole || undefined,
    min_rank: filterRankMin || undefined,
    max_rank: filterRankMax || undefined,
  });

  return (
    <div className={sc.page} data-k="lft">
      <PageHero
        className={sc.band}
        height={330}
        img={PHOTO.confetti}
        imgPos="center 42%"
        crumb={
          <nav aria-label="パンくずリスト" className="ns-crumb">
            <Link href="/scout">Scout</Link>
            <ChevronRight aria-hidden />
            <span aria-current="page">チームを探す (LFT)</span>
          </nav>
        }
        eyebrow="LFT · LOOKING FOR TEAM"
        title={<>チームを探す<span className={sc.lat}>(LFT)</span></>}
        sub="チームを探している選手を見つける掲示板。"
        actions={isAuthenticated && (
          <Link href="/scout/lft/me" className="ns-btn">
            <Plus aria-hidden /> 自分のLFT
          </Link>
        )}
      />

      <div className="ns-pad">
        <ScoutFilterBar
          statusOptions={FILTER_STATUSES}
          status={filterStatus}
          onStatus={setFilterStatus}
          role={filterRole}
          onRole={setFilterRole}
          roles={ROLES}
          rankMin={filterRankMin}
          onRankMin={setFilterRankMin}
          rankMax={filterRankMax}
          onRankMax={setFilterRankMax}
          ranks={RANKS}
          region={filterRegion}
          onRegion={setFilterRegion}
          regions={REGIONS}
        />

        {isLoading ? (
          <div className={sc.board}>
            {Array.from({ length: 4 }).map((_, i) => <div key={i} className={sc.skel} />)}
          </div>
        ) : !posts || posts.length === 0 ? (
          <div className={cn("ns-empty", sc.none)}>
            <Search aria-hidden />
            <b>条件に合うプレイヤーがいません</b>
            {isAuthenticated && (
              <Link href="/scout/lft/me" className="ns-btn">LFTを登録する</Link>
            )}
          </div>
        ) : (
          <div className={sc.board}>
            {posts.map((p) => <LFTCard key={p.id} post={p} />)}
          </div>
        )}
      </div>
    </div>
  );
}

function LFTCard({ post }: { post: LFTPost }) {
  const status = STATUS_LABEL[post.status] ? post.status : "open";
  return (
    <Link href={`/scout/lft/${post.id}`} className={sc.pc}>
      <span className={sc.pav}>
        {post.avatar_url ? <img src={post.avatar_url} alt="" /> : post.in_game_name.charAt(0)}
      </span>
      <div className={sc.bd}>
        <div className={sc.tp}>
          <div>
            <div className={sc.nm}>
              <span className={sc.st} data-s={status}>{STATUS_LABEL[status]}</span>
              <b>{post.in_game_name}</b>
            </div>
            <div className={sc.roles}>
              {post.roles.map((r) => (
                <span key={r} className="ns-tg" data-en data-tone="v">{r}</span>
              ))}
            </div>
          </div>
          <div className={sc.rt}>
            {/* 大会実績（AXELIA競技ランキング — ランクマッチの自己申告より信頼できる実績） */}
            {post.tier_label && post.rp != null && post.rp > 0 && (
              <span
                className={sc.rb}
                style={{ color: post.tier_color ?? undefined, borderColor: `${post.tier_color}66` }}
                title={`大会実績: ${post.rp} RP${post.ranking ? ` / 総合${post.ranking}位` : ""}`}
              >
                {post.tier_label} · {post.rp}RP
              </span>
            )}
            <span className={sc.ln}>
              {(post.mvps ?? 0) > 0 && <span className={sc.mvp}>⭐MVP×{post.mvps}</span>}
              <span className={cn(sc.rk, rankColor(post.current_rank))}>{post.current_rank}</span>
            </span>
            {post.peak_rank !== post.current_rank && (
              <span className={sc.ln}>
                / 最高 <span className={cn(sc.rk, rankColor(post.peak_rank))}>{post.peak_rank}</span>
              </span>
            )}
          </div>
        </div>
        <div className={sc.meta}>
          {post.region && <span><MapPin aria-hidden />{post.region}</span>}
          {post.activity_time.length > 0 && (
            <span><Clock aria-hidden />{post.activity_time.slice(0, 2).join(" / ")}</span>
          )}
          {post.experience && <span>{EXP_LABEL[post.experience] ?? post.experience}</span>}
          {post.premier === "yes" && <span className={sc.pm}>Premier経験あり</span>}
          {post.agents.length > 0 && (
            <span>{post.agents.slice(0, 3).join(" / ")}{post.agents.length > 3 ? " ..." : ""}</span>
          )}
          {post.deadline && <span className={sc.dl}>期限: {post.deadline}</span>}
        </div>
      </div>
    </Link>
  );
}
