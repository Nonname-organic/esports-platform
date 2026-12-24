"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { Shield } from "lucide-react";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { cn } from "@/lib/utils";
import sc from "@/components/night/scout.module.css";
import { useMyTeams } from "@/features/teams/hooks/use-teams";
import { useCreateLFP } from "@/features/lfp/hooks/use-lfp";
import { LFPForm } from "../_components/lfp-form";

export default function LFPNewPage() {
  const { ready, authed } = useRequireAuth();
  const router = useRouter();
  const { data: teams, isLoading: teamsLoading } = useMyTeams();
  const create = useCreateLFP();

  if (!ready || !authed) return null;

  if (teamsLoading) {
    return (
      <div className={cn(sc.page, sc.wait)} data-k="lfp">
        <i aria-hidden />
      </div>
    );
  }

  if (!teams || teams.length === 0) {
    return (
      <div className={cn(sc.page, "ns-pad")} data-k="lfp">
        <div className={cn("ns-panel", sc.need)} data-glass>
          <span className="ns-hi"><Shield aria-hidden /></span>
          <p>募集を作成するにはチームオーナーである必要があります。</p>
          <Link href="/teams/create" className="ns-btn">チームを作成</Link>
        </div>
      </div>
    );
  }

  return (
    <div className={cn(sc.page, "ns-pad")} data-k="lfp">
      <LFPForm
        teams={teams}
        onSubmit={async (data) => {
          const res = await create.mutateAsync(data);
          router.push(`/scout/lfp/${res.data.id}`);
        }}
        isSubmitting={create.isPending}
        error={create.isError ? (create.error instanceof Error ? create.error.message : "作成に失敗しました") : undefined}
      />
    </div>
  );
}
