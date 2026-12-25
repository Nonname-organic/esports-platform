"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Settings, AlertCircle, Loader2, Tag as TagIcon, Award, Users, ExternalLink, Trash2 } from "lucide-react";
import { useTeam, useUpdateTeam, useDeleteTeam } from "@/features/teams/hooks/use-teams";
import { TagEditor } from "@/components/tag-editor";
import { SponsorEditor } from "@/components/sponsor-editor";
import { ImageUpload } from "@/components/image-upload";
import { cn } from "@/lib/utils";
import { BackLink } from "@/components/back-link";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import a from "@/components/night/acct.module.css";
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

  if (!team) return (
    <div className="ns-pad py-16">
      <div className="ns-empty"><AlertCircle aria-hidden /><b>チームが見つかりません</b></div>
    </div>
  );

  const isOwner = String(team.owner_id) === String(user?.id) || user?.role === "admin";

  return (
    <>
      <PageHero
        className={a.ac}
        height={270}
        img={PHOTO.venue}
        imgPos="center 45%"
        crumb={<BackLink fallback="/teams" />}
        eyebrow={<><Settings aria-hidden className="h-3.5 w-3.5" />TEAM SETTINGS</>}
        title="チーム設定"
        sub={`${team.name} [${team.tag}]`}
      />

      <div className={cn("ns-pad", a.acc, a.nar)}>
        {/* 管理サブナビ */}
        <nav className={a.snav} aria-label="チーム管理">
          <Link href={`/teams/${id}/members`}><Users aria-hidden />メンバー管理</Link>
          <Link href={`/teams/${id}/edit`} aria-current="page"><Settings aria-hidden />チーム編集</Link>
          <Link href={`/teams/${id}`}><ExternalLink aria-hidden />公開ページ</Link>
        </nav>

        <form onSubmit={onSubmit} className="space-y-[18px]">
          {updateTeam.isError && (
            <p role="alert" className="ns-msg" data-tone="err">
              <AlertCircle aria-hidden />
              {updateTeam.error instanceof Error ? updateTeam.error.message : "更新に失敗しました"}
            </p>
          )}

          <section className={a.card2}>
            <h2>基本情報</h2>
            <div className="ns-form mt-5">
              <div className={a.frow2}>
                <div className="ns-fl">
                  <label htmlFor="team-name">チーム名</label>
                  <input id="team-name" {...register("name")} className="ns-inp" aria-invalid={!!errors.name} />
                  {errors.name && <p className="ns-ferr"><AlertCircle aria-hidden />{errors.name.message}</p>}
                </div>
                <div className="ns-fl">
                  <label htmlFor="team-tag">タグ</label>
                  <input id="team-tag" {...register("tag")} className="ns-inp" aria-invalid={!!errors.tag} />
                </div>
              </div>
              <div className="ns-fl">
                <label htmlFor="team-reading">チーム名の読み方</label>
                <input id="team-reading" {...register("name_reading")} className="ns-inp" aria-invalid={!!errors.name_reading} placeholder="例: あくせりあ" />
                <p className="ns-hint">実況や配信で読み上げるときに使います（公開）。空にすると消えます</p>
              </div>
              <div className="ns-fl">
                <label htmlFor="team-desc">説明</label>
                <textarea id="team-desc" {...register("description")} rows={3} className="ns-tarea" />
              </div>
              <div className="ns-fl">
                <label htmlFor="team-country">国・地域</label>
                <input id="team-country" {...register("country")} className="ns-inp" />
              </div>
            </div>
          </section>

          <section className={a.card2}>
            <h2>ブランディング</h2>
            {/* ファイルアップロード + URL指定の両対応（作成画面と同じImageUpload） */}
            <div className="ns-form mt-5">
              <div className={a.frow2}>
                <Controller name="logo_url" control={control} render={({ field }) => (
                  <ImageUpload value={field.value ?? ""} onChange={field.onChange} purpose="team_logo" label="チームロゴ" aspectRatio="square" />
                )} />
                <Controller name="banner_url" control={control} render={({ field }) => (
                  <ImageUpload value={field.value ?? ""} onChange={field.onChange} purpose="team_banner" label="バナー画像" aspectRatio="banner" />
                )} />
              </div>
              <div className="ns-fl">
                <label htmlFor="team-twitter">Twitter</label>
                <input id="team-twitter" {...register("twitter_handle")} className="ns-inp" placeholder="@なし" />
              </div>
            </div>
          </section>

          {/* 戦績の詳細分析の公開設定（第2層のみ。大会結果・ランキングは常に公開） */}
          <section className={a.card2}>
            <label className="ns-chk">
              <input type="checkbox" {...register("stats_public")} />
              <span>
                <b className="block text-[14.5px] text-white">戦績の詳細分析を公開する</b>
                マップ別勝率・構成などの傾向分析の公開設定です。オフにしても大会結果・順位・ランキング掲載は公開されたまま、
                プラットフォーム全体の統計にはチーム名なしで集計されます。
              </span>
            </label>
          </section>

          <div className={a.fbt}>
            <button type="submit" disabled={isSubmitting} className="ns-btn">
              {isSubmitting && <Loader2 aria-hidden className="animate-spin" />}
              {isSubmitting ? "保存中..." : "変更を保存"}
            </button>
            <button type="button" onClick={() => router.back()} className="ns-btn-line">
              キャンセル
            </button>
          </div>
        </form>

        {/* タグ・スポンサーはその場で保存する。保存フォームの外に置き、押してもチームの保存が走らないようにする */}
        <section className={a.card2}>
          <h2><TagIcon aria-hidden /> タグ</h2>
          <p className={a.lead2}>Beginner / Premier / Online など（検索・分類に使われます）</p>
          <TagEditor entityType="team" entityId={id} />
        </section>

        <section className={a.card2}>
          <h2><Award aria-hidden /> スポンサー</h2>
          <SponsorEditor teamId={id} />
        </section>

        {/* 危険な操作 */}
        <section className={a.card2} data-danger>
          <h2>危険な操作</h2>
          <p className={a.lead2}>チームを削除すると全メンバーが脱退し、データは復元できません。</p>
          <button type="button" onClick={handleDelete} disabled={deleteTeam.isPending} className="ns-btn-danger mt-4">
            <Trash2 aria-hidden />
            {deleteTeam.isPending ? "削除中..." : "チームを削除する"}
          </button>
        </section>
      </div>
    </>
  );
}
