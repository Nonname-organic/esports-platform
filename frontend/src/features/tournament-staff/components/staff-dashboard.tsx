"use client";

import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Settings, UserCog, X } from "lucide-react";
import a from "@/components/night/acct.module.css";
import o from "@/components/night/org.module.css";
import { cn, getStatusLabel, getStatusTone } from "@/lib/utils";
import { STAFF_PERMISSIONS, staffApi, useMyStaffAssignments } from "../api/staff-api";

/** ダッシュボードの「大会スタッフの招待」と「担当している大会」。どちらも無ければ何も出さない */
export function StaffDashboardSection() {
  const qc = useQueryClient();
  const { data } = useMyStaffAssignments();
  const respond = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "accept" | "decline" }) => staffApi.respond(id, action),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["staff", "mine"] }),
  });

  const invitations = (data ?? []).filter((a) => a.status === "invited");
  const staffing = (data ?? []).filter((a) => a.status === "accepted");
  if (invitations.length === 0 && staffing.length === 0) return null;

  const labels = (perms: string[]) =>
    STAFF_PERMISSIONS.filter((p) => perms.includes(p.key)).map((p) => p.label).join("・");

  return (
    <>
      {invitations.length > 0 && (
        <section className={a.card2} data-warn="">
          <h2><UserCog aria-hidden />大会スタッフの招待</h2>
          <ul className="mt-4">
            {invitations.map((x) => (
              <li key={x.id} className={a.lrow}>
                <div className={a.inf}>
                  <b className={a.t}>{x.tournament_name}</b>
                  <p>任される操作: {labels(x.permissions)}</p>
                </div>
                <div className={a.acts2}>
                  <button type="button" disabled={respond.isPending} className={a.btnOk}
                    onClick={() => respond.mutate({ id: x.id, action: "accept" })}>
                    <Check aria-hidden />承諾
                  </button>
                  <button type="button" disabled={respond.isPending} className={a.btnNo}
                    onClick={() => respond.mutate({ id: x.id, action: "decline" })}>
                    <X aria-hidden />辞退
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {respond.isError && (
            <p role="alert" className="ns-msg mt-3" data-tone="err">
              {respond.error instanceof Error ? respond.error.message : "返事を送れませんでした"}
            </p>
          )}
        </section>
      )}

      {staffing.length > 0 && (
        <section aria-labelledby="staffing-h">
          <h2 id="staffing-h" className="mb-3 text-[15px] font-black tracking-[0.06em]">担当している大会（スタッフ）</h2>
          <div className={o.dgrid}>
            {staffing.map((x) => (
              <div key={x.id} className={cn(o.dc, "p-[18px]")}>
                <div className={a.bdgs}>
                  <span className="ns-tg" data-en="" data-tone="v">{x.game}</span>
                  <span className="ns-badge" data-tone={getStatusTone(x.tournament_status)}>{getStatusLabel(x.tournament_status)}</span>
                </div>
                <p className="mt-3 truncate text-[16px] font-black tracking-[0.03em]">{x.tournament_name}</p>
                <p className="mt-1 text-[12.5px] text-[var(--dim)]">{labels(x.permissions)}</p>
                <Link href={`/organizer/tournaments/${x.tournament_id}`} className="ns-btn-line mt-4 w-full">
                  <Settings aria-hidden />管理
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
