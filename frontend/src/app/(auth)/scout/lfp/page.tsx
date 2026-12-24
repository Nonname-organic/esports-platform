"use client";

import { useState } from "react";
import { rankColor } from "@/lib/valorant";
import Link from "next/link";
import { Users, ChevronRight, Plus, Shield, Clock, MapPin, Star } from "lucide-react";
import { useLFPList } from "@/features/lfp/hooks/use-lfp";
import { useAuthStore } from "@/store/auth-store";
import { cn } from "@/lib/utils";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import sc from "@/components/night/scout.module.css";
import type { LFPPost } from "@/features/lfp/api/lfp-api";
import { ScoutFilterBar, type ScoutStatusOption } from "../_components/scout-filter-bar";

const ROLES = ["Duelist", "Initiator", "Controller", "Sentinel", "Flex", "IGL"];
const RANKS = ["Iron", "Bronze", "Silver", "Gold", "Platinum", "Diamond", "Ascendant", "Immortal", "Radiant"];
const REGIONS = ["全国", "北海道", "東北", "関東", "中部", "関西", "中国", "四国", "九州", "海外", "オンラインのみ"];


const STATUS_LABEL: Record<string, string> = {
  open: "募集中",
  paused: "一時停止",
  closed: "募集終了",
};

// フィルタピル配色はカードバッジ(STATUS_LABEL)と同系統
const FILTER_STATUSES: ScoutStatusOption[] = [
  { value: "", label: "すべて" },
  { value: "open", label: "募集中", color: "#34d399" },
  { value: "paused", label: "一時停止", color: "#facc15" },
  { value: "closed", label: "募集終了", color: "#94a3b8" },
];

export default function LFPListPage() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [filterRole, setFilterRole] = useState("");
  const [filterRegion, setFilterRegion] = useState("");
  const [filterRankMin, setFilterRankMin] = useState("");
  const [filterRankMax, setFilterRankMax] = useState("");
  const [filterStatus, setFilterStatus] = useState("open");

  const { data: posts, isLoading } = useLFPList({
    status: filterStatus || undefined,
    region: filterRegion || undefined,
    role: filterRole || undefined,
    min_rank: filterRankMin || undefined,
    max_rank: filterRankMax || undefined,
  });

  return (
    <div className={sc.page} data-k="lfp">
      <PageHero
        className={sc.band}
        height={330}
        img={PHOTO.arena}
        imgPos="center 40%"
        crumb={
          <nav aria-label="パンくずリスト" className="ns-crumb">
            <Link href="/scout">Scout</Link>
            <ChevronRight aria-hidden />
            <span aria-current="page">チーム募集 (LFP)</span>
          </nav>
        }
        eyebrow="LFP · LOOKING FOR PLAYERS"
        title={<>チーム募集<span className={sc.lat}>(LFP)</span></>}
        sub="メンバーを募集しているチームを見つける掲示板。"
        actions={isAuthenticated && (
          <Link href="/scout/lfp/new" className="ns-btn">
            <Plus aria-hidden /> 募集を作成
          </Link>
        )}
      />

      <div className="ns-pad">
        {/* フィルター */}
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

        {/* 結果 */}
        {isLoading ? (
          <div className={sc.board}>
            {Array.from({ length: 4 }).map((_, i) => <div key={i} className={sc.skel} />)}
          </div>
        ) : !posts || posts.length === 0 ? (
          <div className={cn("ns-empty", sc.none)}>
            <Users aria-hidden />
            <b>条件に合う募集がありません</b>
            {isAuthenticated && (
              <Link href="/scout/lfp/new" className="ns-btn">最初の募集を作成</Link>
            )}
          </div>
        ) : (
          <div className={sc.board}>
            {posts.map((p) => <LFPCard key={p.id} post={p} />)}
          </div>
        )}
      </div>
    </div>
  );
}

function LFPCard({ post }: { post: LFPPost }) {
  const status = STATUS_LABEL[post.status] ? post.status : "open";
  return (
    <Link href={`/scout/lfp/${post.id}`} className={sc.pc}>
      {/* チームロゴ */}
      <span className={sc.pav} data-logo={post.team_logo_url ? "" : undefined}>
        {post.team_logo_url ? <img src={post.team_logo_url} alt="" /> : <Shield aria-hidden />}
      </span>

      <div className={sc.bd}>
        <div className={sc.tp}>
          <div>
            <div className={sc.nm}>
              <span className={sc.st} data-s={status}>{STATUS_LABEL[status]}</span>
              <span className={sc.tm}>{post.team_name} [{post.team_tag}]</span>
            </div>
            <h3>{post.title}</h3>
          </div>
          <div className={sc.rt}>
            {/* チームの大会実績（AXELIA競技ランキング） */}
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
              {(post.championships ?? 0) > 0 && <span className={sc.mvp}>🏆×{post.championships}</span>}
              <span className={cn(sc.rk, rankColor(post.min_rank))}>{post.min_rank}〜</span>
              <span>· {post.headcount}名募集</span>
            </span>
          </div>
        </div>

        <div className={sc.meta}>
          {post.roles.map((r) => (
            <span key={r} className="ns-tg" data-en data-tone="v">{r}</span>
          ))}
          {post.region && <span><MapPin aria-hidden />{post.region}</span>}
          {post.activity_level && <span><Star aria-hidden />{post.activity_level}</span>}
          {post.activity_time.length > 0 && (
            <span><Clock aria-hidden />{post.activity_time.slice(0, 2).join(" / ")}</span>
          )}
          {post.deadline && <span className={sc.dl}>期限: {post.deadline}</span>}
        </div>
      </div>
    </Link>
  );
}
