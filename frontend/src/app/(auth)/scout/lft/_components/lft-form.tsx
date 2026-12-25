"use client";

import type { ReactNode } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import { ChevronRight, ChevronDown, AlertCircle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { VALORANT_AGENTS, VALORANT_RANKS } from "@/lib/valorant";
import sc from "@/components/night/scout.module.css";
import type { LFTCreateInput, LFTPost } from "@/features/lft/api/lft-api";
import { CheckTiles, RadioTiles } from "../../_components/choice-tiles";

export const ROLES = ["Duelist", "Initiator", "Controller", "Sentinel", "Flex", "IGL"];
// ランクは division 付き25段階（lib/valorant.ts に集約）。既存 import 互換のため再エクスポート
export const RANKS = VALORANT_RANKS;
export const REGIONS = ["全国", "北海道", "東北", "関東", "中部", "関西", "中国", "四国", "九州", "海外", "オンラインのみ"];
export const ACTIVITY_TIMES = ["平日昼", "平日夜", "土日昼", "土日夜", "不定期"];

// エージェント一覧は lib/valorant.ts に集約している（既存の import 互換のため再エクスポート）
export { VALORANT_AGENTS };

const schema = z.object({
  status: z.enum(["open", "negotiating", "closed"]),
  roles: z.array(z.string()).min(1, "ロールを1つ以上選択してください"),
  current_rank: z.string().min(1, "現在ランクを選択してください"),
  peak_rank: z.string().min(1, "最高ランクを選択してください"),
  region: z.string().min(1, "活動地域を選択してください"),
  activity_time: z.array(z.string()),
  experience: z.string().optional(),
  premier: z.string().optional(),
  agents: z.array(z.string()),
  description: z.string().max(1000, "1000文字以内").optional(),
  conditions: z.string().max(500, "500文字以内").optional(),
  discord: z.string().max(100).optional(),
  twitter: z.string().max(100).optional(),
  deadline: z.string().optional(),
  is_public: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

const STATUS_OPTIONS = [
  { value: "open", label: "募集中" },
  { value: "negotiating", label: "交渉中" },
  { value: "closed", label: "募集停止" },
];
const EXP_OPTIONS = [
  { value: "none", label: "なし" },
  { value: "some", label: "少しあり" },
  { value: "many", label: "多数あり" },
];
const PREMIER_OPTIONS = [
  { value: "none", label: "なし" },
  { value: "yes", label: "あり" },
];

interface LFTFormProps {
  defaultValues?: Partial<LFTPost> & { player_name?: string };
  onSubmit: (data: LFTCreateInput) => Promise<void>;
  isSubmitting: boolean;
  error?: string;
  isEdit?: boolean;
  /** フォームの上に出すもの（公開中の案内と削除） */
  banner?: ReactNode;
}

export function LFTForm({ defaultValues, onSubmit, isSubmitting, error, isEdit, banner }: LFTFormProps) {
  const { register, handleSubmit, control, watch, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      status: (defaultValues?.status as "open" | "negotiating" | "closed") ?? "open",
      roles: defaultValues?.roles ?? [],
      current_rank: defaultValues?.current_rank ?? "",
      peak_rank: defaultValues?.peak_rank ?? "",
      region: defaultValues?.region ?? "",
      activity_time: defaultValues?.activity_time ?? [],
      experience: defaultValues?.experience ?? "",
      premier: defaultValues?.premier ?? "",
      agents: defaultValues?.agents ?? [],
      description: defaultValues?.description ?? "",
      conditions: defaultValues?.conditions ?? "",
      discord: defaultValues?.discord ?? "",
      twitter: defaultValues?.twitter ?? "",
      deadline: defaultValues?.deadline ?? "",
      is_public: defaultValues?.is_public ?? true,
    },
  });

  const descLen = watch("description")?.length ?? 0;
  const condLen = watch("conditions")?.length ?? 0;
  const mode = isEdit ? "編集" : "作成";

  const submit = handleSubmit(async (values) => {
    await onSubmit({
      ...values,
      experience: values.experience || undefined,
      premier: values.premier || undefined,
      description: values.description || undefined,
      conditions: values.conditions || undefined,
      discord: values.discord || undefined,
      twitter: values.twitter || undefined,
      deadline: values.deadline || undefined,
    });
  });

  const rankSelect = (name: "current_rank" | "peak_rank", id: string) => (
    <span className="ns-selw">
      <select id={id} {...register(name)} aria-invalid={errors[name] ? true : undefined}>
        <option value="">選択してください</option>
        {RANKS.map((r) => <option key={r} value={r}>{r}</option>)}
      </select>
      <ChevronDown aria-hidden />
    </span>
  );

  return (
    <div className={sc.fwrap}>
      {banner}

      <nav aria-label="パンくずリスト" className="ns-crumb">
        <Link href="/scout">Scout</Link>
        <ChevronRight aria-hidden />
        <Link href="/scout/lft">LFT</Link>
        <ChevronRight aria-hidden />
        <span aria-current="page">{mode}</span>
      </nav>

      <div className={sc.fhead}>
        <div>
          <span className={sc.mode}>{mode}</span>
          <h1>チームを探す<span className={sc.lat}>(LFT)</span></h1>
        </div>
        {defaultValues?.player_name && (
          <p className={sc.pn}>
            <span aria-hidden>{defaultValues.player_name.charAt(0)}</span>
            {defaultValues.player_name}
          </p>
        )}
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
              <span className="ns-lb">募集状況</span>
              <Controller name="status" control={control} render={({ field }) => (
                <RadioTiles options={STATUS_OPTIONS} value={field.value} onChange={field.onChange} />
              )} />
            </div>
          </div>
        </section>

        {/* スキル・ランク */}
        <section className={cn("ns-panel", sc.fsec)}>
          <h2><em>02</em>スキル情報</h2>
          <div className={sc.form}>
            <div className="ns-fl">
              <span className="ns-lb">希望ロール<span className="ns-req">*</span></span>
              <Controller name="roles" control={control} render={({ field }) => (
                <CheckTiles options={ROLES} value={field.value} onChange={field.onChange} />
              )} />
              {errors.roles && <p className="ns-ferr">{errors.roles.message}</p>}
            </div>

            <div className={sc.frow}>
              <div className="ns-fl">
                <label htmlFor="lft-cur">現在ランク<span className="ns-req">*</span></label>
                {rankSelect("current_rank", "lft-cur")}
                {errors.current_rank && <p className="ns-ferr">{errors.current_rank.message}</p>}
              </div>
              <div className="ns-fl">
                <label htmlFor="lft-peak">最高ランク<span className="ns-req">*</span></label>
                {rankSelect("peak_rank", "lft-peak")}
                {errors.peak_rank && <p className="ns-ferr">{errors.peak_rank.message}</p>}
              </div>
            </div>

            {/* エージェント選択 */}
            <div className="ns-fl">
              <span className="ns-lb">メインエージェント</span>
              <Controller name="agents" control={control} render={({ field }) => (
                <div className={sc.agp}>
                  {VALORANT_AGENTS.map((group) => (
                    <div key={group.role}>
                      <p>{group.role}</p>
                      <div className={sc.agrow}>
                        {group.agents.map((agent) => (
                          <button
                            key={agent}
                            type="button"
                            aria-pressed={field.value.includes(agent)}
                            onClick={() => {
                              const next = field.value.includes(agent)
                                ? field.value.filter((a) => a !== agent)
                                : [...field.value, agent];
                              field.onChange(next);
                            }}
                          >
                            {agent}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )} />
            </div>
          </div>
        </section>

        {/* 活動スタイル */}
        <section className={cn("ns-panel", sc.fsec)}>
          <h2><em>03</em>活動スタイル</h2>
          <div className={sc.form}>
            <div className={cn("ns-fl", sc.narrow)}>
              <label htmlFor="lft-region">活動地域<span className="ns-req">*</span></label>
              <span className="ns-selw">
                <select id="lft-region" {...register("region")} aria-invalid={errors.region ? true : undefined}>
                  <option value="">選択してください</option>
                  {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
                <ChevronDown aria-hidden />
              </span>
              {errors.region && <p className="ns-ferr">{errors.region.message}</p>}
            </div>

            <div className="ns-fl">
              <span className="ns-lb">活動時間</span>
              <Controller name="activity_time" control={control} render={({ field }) => (
                <CheckTiles options={ACTIVITY_TIMES} value={field.value} onChange={field.onChange} />
              )} />
            </div>

            <div className={sc.frow}>
              <div className="ns-fl">
                <span className="ns-lb">大会経験</span>
                <Controller name="experience" control={control} render={({ field }) => (
                  <RadioTiles options={EXP_OPTIONS} value={field.value ?? ""} onChange={field.onChange} />
                )} />
              </div>
              <div className="ns-fl">
                <span className="ns-lb">Premier経験</span>
                <Controller name="premier" control={control} render={({ field }) => (
                  <RadioTiles options={PREMIER_OPTIONS} value={field.value ?? ""} onChange={field.onChange} />
                )} />
              </div>
            </div>
          </div>
        </section>

        {/* 自己PR・希望条件 */}
        <section className={cn("ns-panel", sc.fsec)}>
          <h2><em>04</em>自己PR・希望条件</h2>
          <div className={sc.form}>
            <div className="ns-fl">
              <label htmlFor="lft-desc">
                自己PR
                <small className={sc.cnt} data-hi={descLen > 900 || undefined}>{descLen}/1000</small>
              </label>
              <textarea id="lft-desc" {...register("description")} rows={5} className="ns-tarea"
                placeholder="プレイスタイル、強み、意気込みなどを自由に書いてください" />
              {errors.description && <p className="ns-ferr">{errors.description.message}</p>}
            </div>

            <div className="ns-fl">
              <label htmlFor="lft-cond">
                希望条件
                <small className={sc.cnt} data-hi={condLen > 450 || undefined}>{condLen}/500</small>
              </label>
              <textarea id="lft-cond" {...register("conditions")} rows={3} className="ns-tarea"
                placeholder={"・週4以上活動希望\n・競技志向のチーム希望\n・VC必須"} />
              {errors.conditions && <p className="ns-ferr">{errors.conditions.message}</p>}
            </div>
          </div>
        </section>

        {/* 連絡先・その他 */}
        <section className={cn("ns-panel", sc.fsec)}>
          <h2><em>05</em>連絡先・その他</h2>
          <div className={sc.form}>
            <div className={sc.frow}>
              <div className="ns-fl">
                <label htmlFor="lft-dc">Discord（任意）</label>
                <input id="lft-dc" {...register("discord")} className="ns-inp" placeholder="username" />
              </div>
              <div className="ns-fl">
                <label htmlFor="lft-tw">X / Twitter（任意）</label>
                <input id="lft-tw" {...register("twitter")} className="ns-inp" placeholder="@username" />
              </div>
            </div>
            <div className={cn("ns-fl", sc.narrow)}>
              <label htmlFor="lft-dl">募集期限（任意）</label>
              <input id="lft-dl" type="date" {...register("deadline")} className="ns-inp" />
            </div>
          </div>
        </section>

        {/* 公開設定 */}
        <section className={cn("ns-panel", sc.fsec)}>
          <h2><em>06</em>公開設定</h2>
          <div className={sc.form}>
            <Controller name="is_public" control={control} render={({ field }) => (
              <div className={sc.pubc}>
                {[
                  { value: true, label: "公開", desc: "スカウト・チーム担当者が検索できる" },
                  { value: false, label: "非公開", desc: "URLを知っている人のみ閲覧可能" },
                ].map(({ value, label, desc }) => (
                  <label key={String(value)} data-on={field.value === value || undefined}>
                    <input type="radio" name="lft-public" checked={field.value === value} onChange={() => field.onChange(value)} />
                    <span><b>{label}</b><small>{desc}</small></span>
                  </label>
                ))}
              </div>
            )} />
          </div>
        </section>

        <div className={sc.fbtns}>
          <Link href="/scout/lft" className="ns-btn-ghost">キャンセル</Link>
          <button type="submit" disabled={isSubmitting} className="ns-btn">
            {isSubmitting && <Loader2 aria-hidden className="animate-spin" />}
            {isEdit ? "変更を保存" : "LFTを登録"}
          </button>
        </div>
      </form>
    </div>
  );
}
