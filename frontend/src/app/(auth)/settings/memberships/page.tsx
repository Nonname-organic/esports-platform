"use client";

import Link from "next/link";
import { AlertCircle, AlertTriangle, Check, ShieldCheck, Loader2 } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import a from "@/components/night/acct.module.css";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useMyMemberships, useDecideMembership } from "@/features/teams/hooks/use-teams";
import { cn } from "@/lib/utils";
import type { MembershipConsent } from "@/types/team";

// tone: g = 確認済み系、a = 本人未確認、r = 否認
const CONSENT_LABEL: Record<MembershipConsent, { label: string; tone: "g" | "a" | "r" }> = {
  self: { label: "本人が作成", tone: "g" },
  invitation: { label: "招待を承認", tone: "g" },
  confirmed: { label: "本人が確認済み", tone: "g" },
  unconfirmed: { label: "本人未確認", tone: "a" },
  rejected: { label: "本人が否認", tone: "r" },
};

/**
 * 自分の所属の確認（RC4）。RC4 より前に登録された所属は「本人未確認」から始まり、
 * 期限までに確認しないと、大会の名簿・成績の帰属に数えられなくなる。
 */
export default function MembershipsPage() {
  const { ready, authed } = useRequireAuth();
  const { data, isLoading } = useMyMemberships(ready && authed);
  const decide = useDecideMembership();

  if (!ready || !authed) return null;

  const deadline = data?.deadline ? new Date(data.deadline).toLocaleDateString("ja-JP") : null;

  return (
    <>
      <PageHero
        className={a.ac}
        height={270}
        img={PHOTO.players}
        imgPos="center 40%"
        crumb={<BackLink fallback="/settings" />}
        eyebrow={<><ShieldCheck aria-hidden className="h-3.5 w-3.5" />MEMBERSHIPS</>}
        title="所属の確認"
        sub={`本人未確認の所属は、確認するか否認してください${deadline ? `（期限 ${deadline}）` : ""}`}
      />

      <div className={cn("ns-pad", a.acc, a.nar)}>
        <p className="ns-msg" data-tone="warn">
          <AlertTriangle aria-hidden />
          否認すると、その所属は脱退として扱い、その期間の大会の成績はあなたの実績に数えません。誤って否認したときは運営に連絡してください。
        </p>

        {decide.isError && (
          <p role="alert" className="ns-msg" data-tone="err">
            <AlertCircle aria-hidden />
            {decide.error instanceof Error ? decide.error.message : "操作に失敗しました"}
          </p>
        )}

        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-brand-500" /></div>
        ) : !data || data.items.length === 0 ? (
          <div className="ns-empty">
            <ShieldCheck aria-hidden />
            <b>所属しているチームはありません</b>
          </div>
        ) : (
          <div>
            {data.items.map((m) => {
              const view = CONSENT_LABEL[m.consent] ?? { label: m.consent, tone: undefined };
              return (
                <div key={m.id} className={a.lrow}>
                  <span className={a.tlg} aria-hidden>{m.team_tag.slice(0, 3)}</span>
                  <div className={a.inf}>
                    <Link href={`/teams/${m.team_id}`} className={a.t}>{m.team_name}（{m.team_tag}）</Link>
                    <p>
                      {new Date(m.joined_at).toLocaleDateString("ja-JP")} から
                      {m.left_at ? ` ${new Date(m.left_at).toLocaleDateString("ja-JP")} まで` : ""}
                    </p>
                  </div>
                  <span className={a.stx} data-c={view.tone}>{view.label}</span>
                  {m.consent === "unconfirmed" && (
                    <div className={a.acts2}>
                      <button
                        type="button"
                        disabled={decide.isPending}
                        onClick={() => decide.mutate({ id: m.id, confirm: true })}
                        className={a.btnOk}
                      >
                        <Check aria-hidden /> 自分の所属として確認
                      </button>
                      <button
                        type="button"
                        disabled={decide.isPending}
                        onClick={() => {
                          if (window.confirm(`${m.team_name} への所属を否認しますか？（脱退として扱います）`)) {
                            decide.mutate({ id: m.id, confirm: false });
                          }
                        }}
                        className={a.btnNo}
                      >
                        否認する
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
