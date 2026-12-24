"use client";

import Link from "next/link";
import { History } from "lucide-react";
import { useAuthStore } from "@/store/auth-store";

/** チームのログ（メンバー画面の下）への入り口。ログを見られる管理者と主催者にだけ出す。 */
export function TeamLogLink({ id }: { id: string }) {
  const role = useAuthStore((s) => s.user?.role);
  if (role !== "admin" && role !== "organizer") return null;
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
