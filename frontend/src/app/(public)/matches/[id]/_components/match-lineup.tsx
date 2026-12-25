"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { rosterApi } from "@/features/rosters/api/roster-api";
import { useLineups } from "@/features/rosters/hooks/use-rosters";
import { useAuthStore } from "@/store/auth-store";
import pf from "@/components/night/profile.module.css";
import m from "@/components/night/match.module.css";
import type { MatchDetail } from "@/types/match";

/**
 * 試合の出場登録（RC4・D18: 試合を見られる人に公開）。出場登録・成績に載ったのに出場して
 * いない本人は、ここから異議を出せる（C5）。出せるかどうかはサーバーが判定する。
 */
export function MatchLineup({ match }: { match: MatchDetail }) {
  const authed = useAuthStore((s) => s.isAuthenticated);
  const { data: lineup } = useLineups(match.id);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const dispute = useMutation({
    mutationFn: () => rosterApi.createDispute(match.id, reason.trim()),
    onSuccess: () => { setOpen(false); setReason(""); },
  });

  if (!lineup || lineup.entries.length === 0) return null;
  const teams = [match.team1, match.team2].filter(Boolean) as { id: string; name: string }[];

  return (
    <section className="ns-panel">
      <h2 className={pf.h2i} data-jp="">
        <Users aria-hidden="true" /> 出場登録
      </h2>
      <div className={m.lu}>
        {teams.map((t) => (
          <div key={t.id}>
            <b>{t.name}</b>
            {(["starter", "bench"] as const).map((slot) => (
              <p key={slot}>
                <span>{slot === "starter" ? "スターター" : "控え"}: </span>
                {lineup.entries.filter((e) => e.team_id === t.id && e.slot === slot)
                  .map((e) => e.in_game_name ?? "選手").join("、") || "—"}
              </p>
            ))}
          </div>
        ))}
      </div>

      {authed && lineup.locked_at && (
        dispute.isSuccess ? (
          <p role="status" className="ns-msg" data-tone="ok" style={{ marginTop: 12 }}>異議を受け付けました。運営が確認して結果をお知らせします</p>
        ) : !open ? (
          <button type="button" onClick={() => setOpen(true)} className={m.disp}>
            出場していないのに載っている場合（本人のみ）
          </button>
        ) : (
          <div className={m.dispf}>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              aria-label="異議の理由"
              placeholder="出場していない理由・事情"
              className="ns-tarea"
              style={{ minHeight: 84 }}
            />
            <button
              type="button"
              disabled={!reason.trim() || dispute.isPending}
              onClick={() => dispute.mutate()}
              className="ns-btn ns-btn-sm"
            >
              異議を出す
            </button>
            {dispute.isError && (
              <p role="alert" className="ns-ferr">
                {dispute.error instanceof Error ? dispute.error.message : "異議を出せませんでした"}
              </p>
            )}
          </div>
        )
      )}
    </section>
  );
}
