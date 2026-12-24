"use client";

import Link from "next/link";
import { History } from "lucide-react";
import { useAuthStore } from "@/store/auth-store";
import { useTeamAudit } from "@/features/audit/hooks/use-audit";

/**
 * チームのログ（メンバー画面の下）への入り口。ログを見られる人にだけ出す。
 * 見られるのは管理者と、このチームが申請した大会の主催者。後者は画面からは分からないので API に聞き、
 * 読めたときだけ出す（取ったログはメンバー画面でそのまま使われる）。
 */
export function TeamLogLink({ id }: { id: string }) {
  const role = useAuthStore((s) => s.user?.role);
  const mayView = role === "admin" || role === "organizer";
  const { isSuccess } = useTeamAudit(id, mayView);
  if (!mayView || !isSuccess) return null;
  return (
    <div className="mb-4 flex justify-end">
      <Link
        href={`/teams/${id}/members#log`}
        className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-brand-500/40 hover:text-white"
      >
        <History className="h-3.5 w-3.5" /> チームのログ
      </Link>
    </div>
  );
}
