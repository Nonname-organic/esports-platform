"use client";

import { useRouter } from "next/navigation";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Shield, AlertCircle, ChevronDown, Loader2 } from "lucide-react";
import { useCreateTeam } from "@/features/teams/hooks/use-teams";
import { ImageUpload } from "@/components/image-upload";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import a from "@/components/night/acct.module.css";
import { cn } from "@/lib/utils";
import { SELECTABLE_GAMES } from "@/types/tournament";

// 選択可能タイトルは SELECTABLE_GAMES に一元化（現在は VALORANT のみ）
const GAMES = SELECTABLE_GAMES;

const schema = z.object({
  name: z.string().min(2, "2文字以上").max(100, "100文字以内"),
  tag: z.string().min(2, "2文字以上").max(10, "10文字以内").regex(/^[A-Za-z0-9]+$/, "英数字のみ"),
  game: z.enum(["VALORANT"] as const),
  description: z.string().max(1000).optional(),
  country: z.string().max(100).optional(),
  logo_url: z.string().optional(),
  banner_url: z.string().optional(),
  twitter_handle: z.string().max(50).optional(),
});

type FormValues = z.infer<typeof schema>;

export default function TeamCreatePage() {
  const { ready, authed } = useRequireAuth();
  const router = useRouter();

  const createTeam = useCreateTeam();

  const {
    register, handleSubmit, control,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { game: "VALORANT", logo_url: "", banner_url: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    const res = await createTeam.mutateAsync({
      ...values,
      logo_url: values.logo_url || undefined,
      banner_url: values.banner_url || undefined,
      description: values.description || undefined,
      country: values.country || undefined,
      twitter_handle: values.twitter_handle || undefined,
    });
    // 作成後はチーム管理画面（メンバー管理）へ
    router.push(`/teams/${res.data.id}/members`);
  });

  // フックを全部呼んだ後で抜ける（途中で return するとログアウト時にフック数が変わって落ちる）
  if (!ready || !authed) return null;

  const busy = isSubmitting || createTeam.isPending;
  const err = (m?: string) => m && <p className="ns-ferr"><AlertCircle aria-hidden />{m}</p>;

  return (
    <>
      <PageHero
        className={a.ac}
        height={270}
        img={PHOTO.players}
        imgPos="center 40%"
        eyebrow={<><Shield aria-hidden className="h-3.5 w-3.5" />CREATE TEAM</>}
        title="チームを作成"
        sub="あなたが作成したチームのオーナーになります"
      />

      <form onSubmit={onSubmit} className={cn("ns-pad", a.acc, a.nar)}>
        {createTeam.isError && (
          <p role="alert" className="ns-msg" data-tone="err">
            <AlertCircle aria-hidden />
            {createTeam.error instanceof Error ? createTeam.error.message : "作成に失敗しました"}
          </p>
        )}

        {/* 基本情報 */}
        <section className={a.card2}>
          <h2>基本情報</h2>
          <div className="ns-form mt-5">
            <div className="ns-fl">
              <label htmlFor="team-name"><span>チーム名<span className="ns-req">*</span></span></label>
              <input id="team-name" {...register("name")} className="ns-inp" placeholder="Team Awesome" aria-invalid={!!errors.name} />
              {err(errors.name?.message)}
            </div>

            <div className={a.frow2}>
              <div className="ns-fl">
                <label htmlFor="team-tag"><span>タグ<span className="ns-req">*</span></span></label>
                <input
                  id="team-tag"
                  {...register("tag")}
                  className="ns-inp"
                  placeholder="AWE"
                  aria-invalid={!!errors.tag}
                  onChange={(e) => { e.target.value = e.target.value.toUpperCase(); register("tag").onChange(e); }}
                />
                {err(errors.tag?.message)}
              </div>
              <div className="ns-fl">
                <label htmlFor="team-game"><span>ゲーム<span className="ns-req">*</span></span></label>
                <span className="ns-selw">
                  <select id="team-game" {...register("game")}>
                    {GAMES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
                  </select>
                  <ChevronDown aria-hidden />
                </span>
              </div>
            </div>

            <div className="ns-fl">
              <label htmlFor="team-desc">説明</label>
              <textarea id="team-desc" {...register("description")} rows={3} className="ns-tarea" placeholder="チームの紹介、活動方針など..." />
            </div>

            <div className="ns-fl">
              <label htmlFor="team-country">国・地域</label>
              <input id="team-country" {...register("country")} className="ns-inp" placeholder="Japan" />
            </div>
          </div>
        </section>

        {/* ブランディング */}
        <section className={a.card2}>
          <h2>ブランディング</h2>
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
              <label htmlFor="team-twitter">Twitter (@なし)</label>
              <input id="team-twitter" {...register("twitter_handle")} className="ns-inp" placeholder="teamhandle" />
            </div>
          </div>
        </section>

        <div className={a.fbt}>
          <button type="submit" disabled={busy} className="ns-btn">
            {busy && <Loader2 aria-hidden className="animate-spin" />}
            {busy ? "作成中..." : "チームを作成する"}
          </button>
          <button type="button" onClick={() => router.back()} className="ns-btn-line">
            キャンセル
          </button>
        </div>
      </form>
    </>
  );
}
