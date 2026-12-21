"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Settings, AlertCircle, Loader2, Tag as TagIcon, Award } from "lucide-react";
import { useTeam, useUpdateTeam, useDeleteTeam } from "@/features/teams/hooks/use-teams";
import { TagEditor } from "@/components/tag-editor";
import { SponsorEditor } from "@/components/sponsor-editor";
import { ImageUpload } from "@/components/image-upload";
import { cn } from "@/lib/utils";
import { BackLink } from "@/components/back-link";
import { useAuthStore } from "@/store/auth-store";

const schema = z.object({
  name: z.string().min(2).max(100),
  tag: z.string().min(2).max(10).regex(/^[A-Za-z0-9]+$/),
  name_reading: z.string().max(100).optional(),
  description: z.string().max(1000).optional(),
  country: z.string().max(100).optional(),
  // 絶対URL または アップロードで得た相対パス（/api/v1/upload/local/…）の両方を許可
  logo_url: z.string().optional(),
  banner_url: z.string().optional(),
  twitter_handle: z.string().max(50).optional(),
  stats_public: z.boolean().optional(),
});

type FormValues = z.infer<typeof schema>;

export default function TeamEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { data: team, isLoading } = useTeam(id);
  const updateTeam = useUpdateTeam(id);
  const deleteTeam = useDeleteTeam();

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (team) reset({
      name: team.name,
      tag: team.tag,
      name_reading: team.name_reading ?? "",
      description: team.description ?? "",
      country: team.country ?? "",
      logo_url: team.logo_url ?? "",
      banner_url: team.banner_url ?? "",
      twitter_handle: (team as any).twitter_handle ?? "",
      stats_public: (team as any).stats_public ?? true,
    });
  }, [team, reset]);

  const inputClass = (hasError?: boolean) =>
    cn(
      "w-full rounded-lg border bg-white/5 px-3 py-2.5 text-sm text-white placeholder-slate-600 outline-none transition-colors",
      hasError ? "border-red-500/50" : "border-white/10 focus:border-brand-500",
    );

  const onSubmit = handleSubmit(async (values) => {
    await updateTeam.mutateAsync({
      ...values,
      logo_url: values.logo_url || undefined,
      banner_url: values.banner_url || undefined,
    });
    router.push(`/teams/${id}`);
  });

  const handleDelete = async () => {
    if (!confirm("チームを削除しますか？この操作は取り消せません。")) return;
    await deleteTeam.mutateAsync(id);
    router.push("/dashboard");
  };

  if (isLoading) return (
    <div className="flex h-64 items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-brand-500" />
    </div>
  );

  if (!team) return <div className="p-8 text-center text-slate-400">チームが見つかりません</div>;

  const isOwner = String(team.owner_id) === String(user?.id) || user?.role === "admin";

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <BackLink fallback="/teams" />
      {/* 管理サブナビ */}
      <div className="mb-6 flex gap-1 border-b border-white/10">
        <Link href={`/teams/${id}/members`} className="border-b-2 border-transparent px-4 py-2 text-sm font-medium text-slate-400 hover:text-white">
          メンバー管理
        </Link>
        <Link href={`/teams/${id}/edit`} className="border-b-2 border-brand-500 px-4 py-2 text-sm font-semibold text-brand-400">
          チーム編集
        </Link>
        <Link href={`/teams/${id}`} className="border-b-2 border-transparent px-4 py-2 text-sm font-medium text-slate-400 hover:text-white">
          公開ページ
        </Link>
      </div>

      <div className="mb-6 flex items-center gap-3">
        <div className="rounded-xl bg-brand-500/10 p-2">
          <Settings className="h-6 w-6 text-brand-400" />
        </div>
        <div>
          <h1 className="text-xl font-black text-white">チーム設定</h1>
          <p className="text-sm text-slate-500">{team.name}</p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="space-y-5">
        {updateTeam.isError && (
          <div className="flex items-center gap-2 rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
            <AlertCircle className="h-4 w-4" />
            {updateTeam.error instanceof Error ? updateTeam.error.message : "更新に失敗しました"}
          </div>
        )}

        <div className="rounded-xl border border-white/10 bg-slate-900 p-5 space-y-4">
          <h2 className="text-sm font-bold text-white">基本情報</h2>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500">チーム名</label>
            <input {...register("name")} className={inputClass(!!errors.name)} />
            {errors.name && <p className="mt-1 text-xs text-red-400">{errors.name.message}</p>}
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500">チーム名の読み方</label>
            <input {...register("name_reading")} className={inputClass(!!errors.name_reading)} placeholder="例: あくせりあ" />
            <p className="mt-1 text-xs text-slate-600">実況や配信で読み上げるときに使います（公開）。空にすると消えます</p>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500">タグ</label>
            <input {...register("tag")} className={inputClass(!!errors.tag)} />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500">説明</label>
            <textarea {...register("description")} rows={3} className={inputClass()} />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500">国・地域</label>
            <input {...register("country")} className={inputClass()} />
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-slate-900 p-5 space-y-4">
          <h2 className="text-sm font-bold text-white">ブランディング</h2>
          {/* ファイルアップロード + URL指定の両対応（作成画面と同じImageUpload） */}
          <div className="flex gap-5">
            <Controller name="logo_url" control={control} render={({ field }) => (
              <ImageUpload
                value={field.value ?? ""}
                onChange={field.onChange}
                purpose="team_logo"
                label="チームロゴ"
                aspectRatio="square"
              />
            )} />
            <Controller name="banner_url" control={control} render={({ field }) => (
              <ImageUpload
                value={field.value ?? ""}
                onChange={field.onChange}
                purpose="team_banner"
                label="バナー画像"
                aspectRatio="banner"
                className="flex-1"
              />
            )} />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-500">Twitter</label>
            <input {...register("twitter_handle")} className={inputClass()} placeholder="@なし" />
          </div>
        </div>

        {/* 戦績の詳細分析の公開設定（第2層のみ。大会結果・ランキングは常に公開） */}
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <input type="checkbox" {...register("stats_public")} className="mt-0.5 h-4 w-4 accent-brand-500" />
          <span>
            <span className="block text-sm font-semibold text-white">戦績の詳細分析を公開する</span>
            <span className="mt-0.5 block text-xs text-slate-500">
              マップ別勝率・構成などの傾向分析の公開設定です。オフにしても大会結果・順位・ランキング掲載は公開されたまま、
              プラットフォーム全体の統計にはチーム名なしで集計されます。
            </span>
          </span>
        </label>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex-1 rounded-xl bg-brand-500 py-3 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-40 transition-colors"
          >
            {isSubmitting ? "保存中..." : "変更を保存"}
          </button>
          <button type="button" onClick={() => router.back()} className="rounded-xl border border-white/10 px-5 py-3 text-sm text-slate-400 hover:text-white transition-colors">
            キャンセル
          </button>
        </div>

        {/* タグ（差し替えで即保存・フォーム送信とは独立） */}
        <div className="rounded-xl border border-white/10 bg-slate-900 p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
            <TagIcon className="h-4 w-4 text-brand-400" /> タグ
          </h2>
          <p className="mb-3 text-xs text-slate-500">Beginner / Premier / Online など（検索・分類に使われます）</p>
          <TagEditor entityType="team" entityId={id} />
        </div>

        {/* スポンサー（即保存・フォーム送信とは独立） */}
        <div className="rounded-xl border border-white/10 bg-slate-900 p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
            <Award className="h-4 w-4 text-brand-400" /> スポンサー
          </h2>
          <SponsorEditor teamId={id} />
        </div>

        {/* 危険な操作 */}
        <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-5">
          <h2 className="mb-3 text-sm font-bold text-red-400">危険な操作</h2>
          <p className="mb-3 text-xs text-slate-500">チームを削除すると全メンバーが脱退し、データは復元できません。</p>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleteTeam.isPending}
            className="rounded-lg border border-red-500/30 px-4 py-2 text-sm text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
          >
            {deleteTeam.isPending ? "削除中..." : "チームを削除する"}
          </button>
        </div>
      </form>
    </div>
  );
}
