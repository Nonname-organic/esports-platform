"use client";

import Link from "next/link";
import { Plus, Shield, UserPlus } from "lucide-react";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useMyTeams } from "@/features/teams/hooks/use-teams";
import { useAuthStore } from "@/store/auth-store";
import { cn } from "@/lib/utils";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import a from "@/components/night/acct.module.css";

const ROLE_LABEL: Record<string, string> = {
  captain: "キャプテン", player: "プレイヤー", substitute: "補欠", coach: "コーチ", analyst: "アナリスト",
};

/** 自分の立場: オーナーとチーム内のロール（両方あれば並べる） */
function myPosition(isOwner: boolean, role?: string | null): string {
  const parts = [isOwner && "オーナー", role && (ROLE_LABEL[role] ?? role)].filter(Boolean);
  return parts.length ? parts.join("・") : "メンバー";
}

export default function MyTeamsPage() {
  const { ready, authed } = useRequireAuth();
  const { data: teams, isLoading } = useMyTeams();
  const user = useAuthStore((s) => s.user);
  // メンバー管理の画面と同じく、操作できるのはオーナーと管理者だけ
  const owns = (ownerId: string) => String(ownerId) === String(user?.id);

  if (!ready || !authed) return null;

  return (
    <>
      <PageHero
        className={a.ac}
        height={270}
        img={PHOTO.players}
        imgPos="center 40%"
        eyebrow={<><Shield aria-hidden className="h-3.5 w-3.5" />MY TEAMS</>}
        title="マイチーム"
        sub="作成・参加中のチーム"
        actions={
          <>
            <Link href="/teams/invitations" className="ns-btn-line"><UserPlus aria-hidden /> 届いた招待</Link>
            <Link href="/teams/create" className="ns-btn ns-btn-sm"><Plus aria-hidden /> チームを作成</Link>
          </>
        }
      />

      <div className={cn("ns-pad", a.acc)}>
        {isLoading ? (
          <div className="flex justify-center py-20">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
          </div>
        ) : !teams || teams.length === 0 ? (
          <div className="ns-empty">
            <Shield aria-hidden />
            <b>まだチームがありません</b>
            <p>チームを作成するか、チームに参加してください</p>
            <Link href="/teams/create" className="ns-btn ns-btn-sm"><Plus aria-hidden /> チームを作成</Link>
          </div>
        ) : (
          <div className={a.tlist}>
            {teams.map((team) => (
              <article key={team.id} className={a.tc2}>
                {/* ロゴ（無ければタグの文字） */}
                <span className={a.tlg}>
                  {team.logo_url ? <img src={team.logo_url} alt={team.name} /> : team.tag.slice(0, 3)}
                </span>

                {/* 情報 */}
                <div className={a.inf}>
                  <p className={a.nm}><span>{team.name}</span><small>[{team.tag}]</small></p>
                  <p className={a.mt}>
                    <span className="ns-tg" data-en data-tone="v">{team.game}</span>
                    <span>{myPosition(owns(team.owner_id), team.my_role)}</span>
                  </p>
                </div>

                {/* アクション */}
                <div className={a.acts2}>
                  <Link href={`/teams/${team.id}`} className="ns-btn-line" data-small>公開ページ</Link>
                  {(owns(team.owner_id) || user?.role === "admin") && (<>
                    <Link href={`/scout/lfp/new`} className="ns-btn-line" data-small><UserPlus aria-hidden /> 募集</Link>
                    <Link href={`/teams/${team.id}/members`} className="ns-btn ns-btn-sm">メンバー管理</Link>
                  </>)}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
