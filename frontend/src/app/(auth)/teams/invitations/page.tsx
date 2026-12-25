"use client";

import Link from "next/link";
import { AlertCircle, Mail, Loader2, Check, X } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import a from "@/components/night/acct.module.css";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useMyTeamInvitations, useRespondInvitation } from "@/features/teams/hooks/use-teams";
import { cn } from "@/lib/utils";

const ROLE_LABEL: Record<string, string> = {
  captain: "キャプテン", player: "プレイヤー", substitute: "補欠", coach: "コーチ", analyst: "アナリスト",
};


/** 届いたチームへの招待。承認したときだけチームのメンバーになる（RC4） */
export default function TeamInvitationsPage() {
  const { ready, authed } = useRequireAuth();
  const { data: invitations, isLoading } = useMyTeamInvitations(ready && authed);
  const respond = useRespondInvitation();

  if (!ready || !authed) return null;

  return (
    <>
      <PageHero
        className={a.ac}
        height={270}
        img={PHOTO.venue}
        imgPos="center 35%"
        crumb={<BackLink fallback="/teams" />}
        eyebrow={<><Mail aria-hidden className="h-3.5 w-3.5" />INVITATIONS</>}
        title="チームからの招待"
        sub="承認するとチームのメンバーになります。断った招待は 7 日間届きません"
      />

      <div className={cn("ns-pad", a.acc, a.nar)}>
        {respond.isError && (
          <p role="alert" className="ns-msg" data-tone="err">
            <AlertCircle aria-hidden />
            {respond.error instanceof Error ? respond.error.message : "返事に失敗しました"}
          </p>
        )}

        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-brand-500" /></div>
        ) : !invitations || invitations.length === 0 ? (
          <div className="ns-empty">
            <Mail aria-hidden />
            <b>返事待ちの招待はありません</b>
          </div>
        ) : (
          <div>
            {invitations.map((inv) => (
              <div key={inv.id} className={a.lrow}>
                <span className={a.tlg} aria-hidden>{inv.team_tag.slice(0, 3)}</span>
                <div className={a.inf}>
                  <Link href={`/teams/${inv.team_id}`} className={a.t}>{inv.team_name}（{inv.team_tag}）</Link>
                  <p>{ROLE_LABEL[inv.role] ?? inv.role}として ・ 期限 {new Date(inv.expires_at).toLocaleDateString("ja-JP")}</p>
                </div>
                <div className={a.acts2}>
                  <button
                    type="button"
                    disabled={respond.isPending}
                    onClick={() => respond.mutate({ id: inv.id, accept: true })}
                    className={a.btnOk}
                  >
                    <Check aria-hidden /> 承認する
                  </button>
                  <button
                    type="button"
                    disabled={respond.isPending}
                    onClick={() => respond.mutate({ id: inv.id, accept: false })}
                    className={a.btnNo}
                  >
                    <X aria-hidden /> 断る
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
