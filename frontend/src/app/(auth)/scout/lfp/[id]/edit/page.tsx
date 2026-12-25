"use client";

import { use } from "react";
import { useRouter } from "next/navigation";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { cn } from "@/lib/utils";
import sc from "@/components/night/scout.module.css";
import { useMyTeams } from "@/features/teams/hooks/use-teams";
import { useLFP, useUpdateLFP } from "@/features/lfp/hooks/use-lfp";
import { LFPForm } from "../../_components/lfp-form";

export default function LFPEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { ready, authed } = useRequireAuth();
  const router = useRouter();
  const { data: post, isLoading: postLoading } = useLFP(id);
  const { data: teams, isLoading: teamsLoading } = useMyTeams();
  const update = useUpdateLFP(id);

  if (!ready || !authed) return null;

  if (postLoading || teamsLoading) {
    return (
      <div className={cn(sc.page, sc.wait)} data-k="lfp">
        <i aria-hidden />
      </div>
    );
  }

  if (!post || !teams) return null;

  return (
    <div className={cn(sc.page, "ns-pad")} data-k="lfp">
      <LFPForm
        teams={teams}
        defaultValues={post}
        onSubmit={async (data) => {
          await update.mutateAsync(data);
          router.push(`/scout/lfp/${id}`);
        }}
        isSubmitting={update.isPending}
        error={update.isError ? (update.error instanceof Error ? update.error.message : "更新に失敗しました") : undefined}
      />
    </div>
  );
}
