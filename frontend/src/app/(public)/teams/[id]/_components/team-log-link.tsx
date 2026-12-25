"use client";

import Link from "next/link";
import { History } from "lucide-react";
import { useAuthStore } from "@/store/auth-store";
import p from "@/components/night/profile.module.css";

/** チームのログ（メンバー画面の下）への入り口。ログを見られる管理者にだけ出す。 */
export function TeamLogLink({ id }: { id: string }) {
  const role = useAuthStore((s) => s.user?.role);
  if (role !== "admin") return null;
  return (
    <div className={p.logLink}>
      <Link href={`/teams/${id}/members#log`} className="ns-btn-line" data-small>
        <History aria-hidden /> チームのログ
      </Link>
    </div>
  );
}
