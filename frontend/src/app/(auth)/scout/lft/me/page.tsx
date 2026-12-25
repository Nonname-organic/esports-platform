"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Trash2, Loader2, ExternalLink, User2 } from "lucide-react";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useMyLFT, useCreateLFT, useUpdateMyLFT, useDeleteMyLFT } from "@/features/lft/hooks/use-lft";
import { apiClient } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import sc from "@/components/night/scout.module.css";
import { LFTForm, RANKS, REGIONS } from "../_components/lft-form";
import type { LFTPost } from "@/features/lft/api/lft-api";

interface MyPlayer {
  id: string;
  in_game_name: string;
  rank: string | null;
  main_role: string | null;
  sub_roles: string[] | null;
  agent_pool: string[] | null;
  region: string | null;
  discord_id: string | null;
  twitter_handle: string | null;
}

/** プロフィール値が選択肢に含まれる場合のみ初期値に使う（不一致なら空で編集を促す） */
function safeInList(value: string | null | undefined, list: string[]): string {
  return value && list.includes(value) ? value : "";
}

export default function MyLFTPage() {
  const { ready, authed } = useRequireAuth();
  const router = useRouter();
  const { data: lft, isLoading: lftLoading } = useMyLFT();
  const { data: player, isLoading: playerLoading } = useQuery({
    queryKey: ["players", "me"],
    queryFn: () => apiClient.get<{ data: MyPlayer | null }>("/api/v1/players/me"),
    select: (res) => res.data,
  });
  const create = useCreateLFT();
  const update = useUpdateMyLFT();
  const deleteLFT = useDeleteMyLFT();
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!ready || !authed) return null;

  if (lftLoading || playerLoading) {
    return (
      <div className={cn(sc.page, sc.wait)} data-k="lft">
        <i aria-hidden />
      </div>
    );
  }

  // プレイヤー未登録
  if (!player) {
    return (
      <div className={cn(sc.page, "ns-pad")} data-k="lft">
        <div className={cn("ns-panel", sc.need)} data-glass>
          <span className="ns-hi"><User2 aria-hidden /></span>
          <p>LFTを登録するにはプレイヤー登録が必要です。</p>
          <Link href="/players/create" className="ns-btn">プレイヤー登録へ</Link>
        </div>
      </div>
    );
  }

  // プロフィールからの初期値（既存LFTがあればそちらを優先）
  const roles: string[] = lft?.roles?.length
    ? lft.roles
    : [player.main_role, ...(player.sub_roles ?? [])].filter(Boolean) as string[];

  const defaultValues: Partial<LFTPost> & { player_name?: string } = {
    ...(lft ?? {}),
    player_name: player.in_game_name,
    roles,
    current_rank: lft?.current_rank ?? safeInList(player.rank, RANKS),
    peak_rank: lft?.peak_rank ?? "",
    region: lft?.region ?? safeInList(player.region, REGIONS),
    agents: lft?.agents ?? (player.agent_pool ?? []),
    discord: lft?.discord ?? (player.discord_id ?? ""),
    twitter: lft?.twitter ?? (player.twitter_handle ?? ""),
  };

  const handleDelete = async () => {
    await deleteLFT.mutateAsync();
    setConfirmDelete(false);
  };

  return (
    <div className={cn(sc.page, "ns-pad")} data-k="lft">
      <LFTForm
        banner={lft && (
          <div className={sc.live}>
            <p><i aria-hidden />現在LFTを公開中です</p>
            <div className={sc.lr}>
              <Link href={`/scout/lft/${lft.id}`} className="ns-btn-line" data-small>
                <ExternalLink aria-hidden /> 公開ページ
              </Link>
              {!confirmDelete ? (
                <button type="button" onClick={() => setConfirmDelete(true)} className="ns-btn-line" data-small data-del>
                  <Trash2 aria-hidden /> 削除
                </button>
              ) : (
                <>
                  <button type="button" onClick={handleDelete} disabled={deleteLFT.isPending} className="ns-btn-danger" data-small>
                    {deleteLFT.isPending && <Loader2 aria-hidden className="animate-spin" />} 削除する
                  </button>
                  <button type="button" onClick={() => setConfirmDelete(false)} className="ns-btn-line" data-small>
                    取消
                  </button>
                </>
              )}
            </div>
          </div>
        )}
        defaultValues={defaultValues}
        isEdit={!!lft}
        isSubmitting={create.isPending || update.isPending}
        error={
          create.isError ? (create.error instanceof Error ? create.error.message : "登録に失敗しました")
          : update.isError ? (update.error instanceof Error ? update.error.message : "更新に失敗しました")
          : undefined
        }
        onSubmit={async (data) => {
          if (lft) {
            await update.mutateAsync(data);
          } else {
            await create.mutateAsync(data);
          }
          router.push("/scout/lft");
        }}
      />
    </div>
  );
}
