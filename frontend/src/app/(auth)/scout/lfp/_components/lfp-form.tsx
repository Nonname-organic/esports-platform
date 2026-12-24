"use client";

import { useForm, Controller } from "react-hook-form";
import { VALORANT_RANKS } from "@/lib/valorant";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import { ChevronRight, ChevronDown, AlertCircle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { BackLink } from "@/components/back-link";
import sc from "@/components/night/scout.module.css";
import type { LFPCreateInput, LFPPost } from "@/features/lfp/api/lfp-api";
import type { Team } from "@/types/team";
import { CheckTiles, RadioTiles } from "../../_components/choice-tiles";

const ROLES = ["Duelist", "Initiator", "Controller", "Sentinel", "Flex", "IGL"];
const RANKS = VALORANT_RANKS;
const REGIONS = ["全国", "北海道", "東北", "関東", "中部", "関西", "中国", "四国", "九州", "海外", "オンラインのみ"];
const ACTIVITY_TIMES = ["平日昼", "平日夜", "土日昼", "土日夜", "不定期"];
const ACTIVITY_LEVELS = ["エンジョイ", "競技志向", "大会メイン", "Premierメイン"].map((v) => ({ value: v, label: v }));
const TOURNAMENT_OPTIONS = ["Premier", "コミュニティ大会", "オフライン大会"];
const AGE_OPTIONS = ["制限なし", "高校生以上", "18歳以上"].map((v) => ({ value: v, label: v }));

const schema = z.object({
  team_id: z.string().min(1, "チームを選択してください"),
  title: z.string().min(1, "タイトルは必須です").max(200, "200文字以内"),
  status: z.enum(["open", "paused", "closed"]),
  roles: z.array(z.string()).min(1, "ロールを1つ以上選択してください"),
  headcount: z.number().int().min(1).max(5),
  min_rank: z.string().min(1, "希望ランクは必須です"),
  region: z.string().min(1, "活動地域は必須です"),
  activity_time: z.array(z.string()),
  activity_level: z.string().optional(),
  tournaments: z.array(z.string()),
  age_requirement: z.string().optional(),
  description: z.string().max(500, "500文字以内").optional(),
  team_intro: z.string().max(1000, "1000文字以内").optional(),
  discord: z.string().max(100).optional(),
  deadline: z.string().optional(),
  is_public: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

interface LFPFormProps {
  teams: Team[];
  defaultValues?: Partial<LFPPost>;
  onSubmit: (data: LFPCreateInput) => Promise<void>;
  isSubmitting: boolean;
  error?: string;
}

export function LFPForm({ teams, defaultValues, onSubmit, isSubmitting, error }: LFPFormProps) {
  const { register, handleSubmit, control, watch, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      team_id: defaultValues?.team_id ?? (teams.length === 1 ? teams[0].id : ""),
      title: defaultValues?.title ?? "",
      status: (defaultValues?.status as "open" | "paused" | "closed") ?? "open",
      roles: defaultValues?.roles ?? [],
      headcount: defaultValues?.headcount ?? 1,
      min_rank: defaultValues?.min_rank ?? "",
      region: defaultValues?.region ?? "",
      activity_time: defaultValues?.activity_time ?? [],
      activity_level: defaultValues?.activity_level ?? "",
      tournaments: defaultValues?.tournaments ?? [],
      age_requirement: defaultValues?.age_requirement ?? "",
      description: defaultValues?.description ?? "",
      team_intro: defaultValues?.team_intro ?? "",
      discord: defaultValues?.discord ?? "",
      deadline: defaultValues?.deadline ?? "",
      is_public: defaultValues?.is_public ?? true,
    },
  });

  const descLen = watch("description")?.length ?? 0;
  const introLen = watch("team_intro")?.length ?? 0;
  const isEdit = !!defaultValues?.id;
  const mode = isEdit ? "編集" : "作成";

  const submit = handleSubmit(async (values) => {
    await onSubmit({
      ...values,
      activity_level: values.activity_level || undefined,
      age_requirement: values.age_requirement || undefined,
      description: values.description || undefined,
      team_intro: values.team_intro || undefined,
      discord: values.discord || undefined,
      deadline: values.deadline || undefined,
    });
  });

  return (
    <div className={sc.fwrap}>
      <BackLink />
      {/* パンくず */}
      <nav aria-label="パンくずリスト" className="ns-crumb">
        <Link href="/scout">Scout</Link>
        <ChevronRight aria-hidden />
        <Link href="/scout/lfp">チーム募集</Link>
        <ChevronRight aria-hidden />
        <span aria-current="page">{mode}</span>
      </nav>

      <div className={sc.fhead}>
        <div>
          <span className={sc.mode}>{mode}</span>
          <h1>チームメンバー募集<span className={sc.lat}>(LFP)</span></h1>
          <p className={sc.fsub}>一緒に戦うメンバーを募集しましょう</p>
        </div>
      </div>

      {error && (
        <p role="alert" className={cn("ns-msg", sc.ferr)} data-tone="err">
          <AlertCircle aria-hidden />{error}
        </p>
      )}

      <form onSubmit={submit}>
        {/* 基本情報 */}
        <section className={cn("ns-panel", sc.fsec)}>
          <h2><em>01</em>基本情報</h2>
          <div className={sc.form}>
            <div className="ns-fl">
              <label htmlFor="lfp-title">募集タイトル<span className="ns-req">*</span></label>
              <input id="lfp-title" {...register("title")} className="ns-inp" placeholder="例: Immortal以上のController募集"
                aria-invalid={errors.title ? true : undefined} />
              {errors.title && <p className="ns-ferr">{errors.title.message}</p>}
            </div>

            <div className={sc.frow}>
              <div className="ns-fl">
                <label htmlFor="lfp-team">チーム<span className="ns-req">*</span></label>
                <span className="ns-selw">
                  <select id="lfp-team" {...register("team_id")} disabled={teams.length === 1}>
                    <option value="">チームを選択</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>{t.name} [{t.tag}]</option>
                    ))}
                  </select>
                  <ChevronDown aria-hidden />
                </span>
                {errors.team_id && <p className="ns-ferr">{errors.team_id.message}</p>}
              </div>
              <div className="ns-fl">
                <label htmlFor="lfp-status">募集状況</label>
                <span className="ns-selw">
                  <select id="lfp-status" {...register("status")}>
                    <option value="open">募集中</option>
                    <option value="paused">一時停止</option>
                    <option value="closed">募集終了</option>
                  </select>
                  <ChevronDown aria-hidden />
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 募集内容 */}
        <section className={cn("ns-panel", sc.fsec)}>
          <h2><em>02</em>募集内容</h2>
          <div className={sc.form}>
            <div className="ns-fl">
              <span className="ns-lb">募集ロール<span className="ns-req">*</span></span>
              <Controller name="roles" control={control} render={({ field }) => (
                <CheckTiles options={ROLES} value={field.value} onChange={field.onChange} />
              )} />
              {errors.roles && <p className="ns-ferr">{errors.roles.message}</p>}
            </div>

            <div className={sc.frow} data-n="3">
              <div className="ns-fl">
                <label htmlFor="lfp-hc">募集人数<span className="ns-req">*</span></label>
                <span className="ns-selw">
                  <select id="lfp-hc" {...register("headcount", { valueAsNumber: true })}>
                    {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}名</option>)}
                  </select>
                  <ChevronDown aria-hidden />
                </span>
              </div>
              <div className="ns-fl">
                <label htmlFor="lfp-rank">希望ランク（最低）<span className="ns-req">*</span></label>
                <span className="ns-selw">
                  <select id="lfp-rank" {...register("min_rank")} aria-invalid={errors.min_rank ? true : undefined}>
                    <option value="">選択してください</option>
                    {RANKS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                  <ChevronDown aria-hidden />
                </span>
                {errors.min_rank && <p className="ns-ferr">{errors.min_rank.message}</p>}
              </div>
              <div className="ns-fl">
                <label htmlFor="lfp-region">活動地域<span className="ns-req">*</span></label>
                <span className="ns-selw">
                  <select id="lfp-region" {...register("region")} aria-invalid={errors.region ? true : undefined}>
                    <option value="">選択してください</option>
                    {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                  <ChevronDown aria-hidden />
                </span>
                {errors.region && <p className="ns-ferr">{errors.region.message}</p>}
              </div>
            </div>
          </div>
        </section>

        {/* 活動スタイル */}
        <section className={cn("ns-panel", sc.fsec)}>
          <h2><em>03</em>活動スタイル</h2>
          <div className={sc.form}>
            <div className="ns-fl">
              <span className="ns-lb">活動時間</span>
              <Controller name="activity_time" control={control} render={({ field }) => (
                <CheckTiles options={ACTIVITY_TIMES} value={field.value} onChange={field.onChange} />
              )} />
            </div>

            <div className="ns-fl">
              <span className="ns-lb">活動レベル</span>
              <Controller name="activity_level" control={control} render={({ field }) => (
                <RadioTiles options={ACTIVITY_LEVELS} value={field.value ?? ""} onChange={field.onChange} />
              )} />
            </div>

            <div className={sc.frow}>
              <div className="ns-fl">
                <span className="ns-lb">大会参加予定</span>
                <Controller name="tournaments" control={control} render={({ field }) => (
                  <CheckTiles options={TOURNAMENT_OPTIONS} value={field.value} onChange={field.onChange} />
                )} />
              </div>
              <div className="ns-fl">
                <span className="ns-lb">年齢条件</span>
                <Controller name="age_requirement" control={control} render={({ field }) => (
                  <RadioTiles options={AGE_OPTIONS} value={field.value ?? ""} onChange={field.onChange} />
                )} />
              </div>
            </div>
          </div>
        </section>

        {/* テキスト情報 */}
        <section className={cn("ns-panel", sc.fsec)}>
          <h2><em>04</em>詳細情報</h2>
          <div className={sc.form}>
            <div className="ns-fl">
              <label htmlFor="lfp-desc">
                加入条件
                <small className={sc.cnt} data-hi={descLen > 450 || undefined}>{descLen}/500</small>
              </label>
              <textarea id="lfp-desc" {...register("description")} rows={4} className="ns-tarea"
                placeholder={"・VC必須\n・報連相できる方\n・向上心ある方"} />
              {errors.description && <p className="ns-ferr">{errors.description.message}</p>}
            </div>

            <div className="ns-fl">
              <label htmlFor="lfp-intro">
                チーム紹介
                <small className={sc.cnt} data-hi={introLen > 900 || undefined}>{introLen}/1000</small>
              </label>
              <textarea id="lfp-intro" {...register("team_intro")} rows={5} className="ns-tarea"
                placeholder="チームの雰囲気や目標を自由に書いてください..." />
              {errors.team_intro && <p className="ns-ferr">{errors.team_intro.message}</p>}
            </div>

            <div className={sc.frow}>
              <div className="ns-fl">
                <label htmlFor="lfp-dc">Discord（任意）</label>
                <input id="lfp-dc" {...register("discord")} className="ns-inp" placeholder="username または サーバー招待リンク" />
              </div>
              <div className="ns-fl">
                <label htmlFor="lfp-dl">募集期限（任意）</label>
                <input id="lfp-dl" type="date" {...register("deadline")} className="ns-inp" />
              </div>
            </div>
          </div>
        </section>

        {/* 公開設定 */}
        <section className={cn("ns-panel", sc.fsec)}>
          <h2><em>05</em>公開設定</h2>
          <div className={sc.form}>
            <Controller name="is_public" control={control} render={({ field }) => (
              <div className={sc.pubc}>
                {[
                  { value: true, label: "公開", desc: "誰でも検索・閲覧可能" },
                  { value: false, label: "非公開", desc: "URLを知っている人のみ閲覧可能" },
                ].map(({ value, label, desc }) => (
                  <label key={String(value)} data-on={field.value === value || undefined}>
                    <input type="radio" name="lfp-public" checked={field.value === value} onChange={() => field.onChange(value)} />
                    <span><b>{label}</b><small>{desc}</small></span>
                  </label>
                ))}
              </div>
            )} />
          </div>
        </section>

        {/* 送信ボタン */}
        <div className={sc.fbtns}>
          <Link href="/scout/lfp" className="ns-btn-ghost">キャンセル</Link>
          <button type="submit" disabled={isSubmitting} className="ns-btn">
            {isSubmitting && <Loader2 aria-hidden className="animate-spin" />}
            {isEdit ? "変更を保存" : "募集を作成"}
          </button>
        </div>
      </form>
    </div>
  );
}
