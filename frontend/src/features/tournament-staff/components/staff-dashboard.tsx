"use client";

import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Settings, UserCog, X } from "lucide-react";
import { cn, getGameColor, getStatusLabel } from "@/lib/utils";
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
    <div className="mb-8 space-y-4">
      {invitations.length > 0 && (
        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-amber-300">
            <UserCog className="h-4 w-4" />大会スタッフの招待
          </h2>
          <ul className="space-y-2">
            {invitations.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-900 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">{a.tournament_name}</p>
                  <p className="text-xs text-slate-500">任される操作: {labels(a.permissions)}</p>
                </div>
                <button type="button" disabled={respond.isPending}
                  onClick={() => respond.mutate({ id: a.id, action: "accept" })}
                  className="flex items-center gap-1 rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-600 disabled:opacity-40 transition-colors">
                  <Check className="h-3.5 w-3.5" />承諾
                </button>
                <button type="button" disabled={respond.isPending}
                  onClick={() => respond.mutate({ id: a.id, action: "decline" })}
                  className="flex items-center gap-1 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:text-white disabled:opacity-40 transition-colors">
                  <X className="h-3.5 w-3.5" />辞退
                </button>
              </li>
            ))}
          </ul>
          {respond.isError && (
            <p className="mt-2 text-xs text-red-400">
              {respond.error instanceof Error ? respond.error.message : "返事を送れませんでした"}
            </p>
          )}
        </section>
      )}

      {staffing.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-bold text-white">担当している大会（スタッフ）</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {staffing.map((a) => (
              <div key={a.id} className="rounded-2xl border border-white/8 bg-slate-900 p-4">
                <div className="mb-2 flex items-center gap-2">
                  <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-bold", getGameColor(a.game))}>{a.game}</span>
                  <span className="text-[10px] text-slate-500">{getStatusLabel(a.tournament_status)}</span>
                </div>
                <p className="mb-1 truncate font-bold text-white">{a.tournament_name}</p>
                <p className="mb-3 text-xs text-slate-500">{labels(a.permissions)}</p>
                <Link href={`/organizer/tournaments/${a.tournament_id}`}
                  className="flex items-center justify-center gap-1 rounded-lg border border-white/10 py-2 text-xs font-semibold text-slate-300 hover:border-brand-500/40 hover:text-brand-400 transition-colors">
                  <Settings className="h-3.5 w-3.5" />管理
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
