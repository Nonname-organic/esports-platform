"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Scale, Swords, User, AlertCircle } from "lucide-react";
import { rosterApi, type ParticipationDispute } from "@/features/rosters/api/roster-api";
import { rosterKeys, useDisputes } from "@/features/rosters/hooks/use-rosters";
import { useAuthStore } from "@/store/auth-store";
import { cn } from "@/lib/utils";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import a from "@/components/night/acct.module.css";
import s from "@/components/night/admin.module.css";
import o from "@/components/night/org.module.css";

const TABS: { status: ParticipationDispute["status"]; label: string }[] = [
  { status: "open", label: "裁定待ち" },
  { status: "upheld", label: "認めた" },
  { status: "dismissed", label: "退けた" },
];

/**
 * 出場の異議の裁定（RC4・C5。管理者だけ）。認めると、その試合のその選手の成績は
 * 個人の通算・実績・RP に数えなくなる（行は消さない）。
 */
export default function AdminDisputesPage() {
  const router = useRouter();
  const hasRole = useAuthStore((s) => s.hasRole);
  const hasHydrated = useAuthStore((s) => s._hasHydrated);
  const isAdmin = hasHydrated && hasRole("admin");
  const [status, setStatus] = useState<ParticipationDispute["status"]>("open");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const { data: rows, isLoading } = useDisputes(status, isAdmin);
  const qc = useQueryClient();
  const resolve = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: "upheld" | "dismissed" }) =>
      rosterApi.resolveDispute(id, decision, notes[id]?.trim() || undefined),
    onSuccess: () => qc.invalidateQueries({ queryKey: rosterKeys.all }),
  });

  useEffect(() => {
    if (hasHydrated && !hasRole("admin")) router.replace("/dashboard");
  }, [hasHydrated, hasRole, router]);

  if (!isAdmin) return null;

  return (
    <>
      <PageHero
        img={PHOTO.players}
        imgPos="center 40%"
        height={270}
        eyebrow={<><Scale aria-hidden className="h-3.5 w-3.5" />ADMIN</>}
        title="出場の異議"
        sub="認めると、その試合の本人の成績を個人の記録に数えなくなります"
      />

      <div className={cn("ns-pad", o.wide)}>
        <nav className={o.otabs} aria-label="裁定の状態">
          {TABS.map((t) => (
            <button key={t.status} type="button" onClick={() => setStatus(t.status)} aria-current={status === t.status ? "page" : undefined}>
              {t.label}
            </button>
          ))}
        </nav>

        {resolve.isError && (
          <p role="alert" className="ns-msg" data-tone="err">
            <AlertCircle aria-hidden />{resolve.error instanceof Error ? resolve.error.message : "裁定できませんでした"}
          </p>
        )}

        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 aria-hidden className="h-6 w-6 animate-spin text-[var(--v2)]" /></div>
        ) : !rows || rows.length === 0 ? (
          <div className={a.emp} style={{ marginTop: 0 }}>ありません</div>
        ) : (
          <div>
            {rows.map((d) => (
              <div key={d.id} className={s.dsp}>
                <div className={s.dtop}>
                  <Link href={`/matches/${d.match_id}`}><Swords aria-hidden />試合を開く</Link>
                  <Link href={`/players/${d.player_id}`}><User aria-hidden />選手</Link>
                  <time dateTime={d.created_at}>{new Date(d.created_at).toLocaleString("ja-JP")}</time>
                </div>
                <p className={s.rs}>{d.reason}</p>
                {d.status === "open" ? (
                  <div className={s.act}>
                    <input
                      value={notes[d.id] ?? ""}
                      onChange={(e) => setNotes({ ...notes, [d.id]: e.target.value })}
                      placeholder="裁定のメモ（本人には送らない）"
                      aria-label="裁定のメモ"
                      className="ns-inp"
                    />
                    <button type="button" disabled={resolve.isPending} onClick={() => resolve.mutate({ id: d.id, decision: "upheld" })}
                      className={a.btnOk}>認める</button>
                    <button type="button" disabled={resolve.isPending} onClick={() => resolve.mutate({ id: d.id, decision: "dismissed" })}
                      className={a.btnNo}>退ける</button>
                  </div>
                ) : (
                  d.resolution_note && <p className={o.memo}>メモ: {d.resolution_note}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
