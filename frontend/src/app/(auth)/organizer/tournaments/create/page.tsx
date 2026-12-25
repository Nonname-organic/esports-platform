"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useForm, Controller, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trophy, ChevronLeft, ChevronRight, AlertCircle, Check, Plus, Trash2, Info, Gift } from "lucide-react";
import { tournamentApi } from "@/features/tournaments/api/tournament-api";
import { ImageUpload } from "@/components/image-upload";
import { AttachmentUpload } from "@/components/attachment-upload";
import { cn } from "@/lib/utils";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import { NightSelect } from "@/components/night/night-select";
import a from "@/components/night/acct.module.css";
import o from "@/components/night/org.module.css";
import { SELECTABLE_GAMES } from "@/types/tournament";
import {
  BO_OPTIONS, DEFAULT_FORM_VALUES, FORM_STEPS, SUPPORTED_GAMES, TIER_OPTIONS,
  type TournamentCreateForm, type SupportedGame, type FormStepId,
} from "@/types/tournament-create";
import { rankRange } from "@/features/participants/api/participants-api";
import { formFieldOf, pointsIssue, rankPointsPayload, stepStatus } from "@/features/tournaments/create-form";
import { ApiError } from "@/lib/api-client";

// ── バリデーション ────────────────────────────────────────────────────────────
const schema = z.object({
  name: z.string().min(2, "2文字以上入力してください").max(200),
  subtitle: z.string().max(200).optional(),
  description: z.string().max(5000).optional(),
  attachments: z.array(z.object({
    name: z.string(),
    url: z.string(),
    key: z.string(),
    size: z.number().optional(),
    content_type: z.string().optional(),
  })).optional(),
  thumbnail_url: z.string().optional(),
  banner_url: z.string().optional(),
  game: z.string().min(1),
  season: z.string().max(50, "50文字以内で入力してください").optional(),
  split: z.string().max(50, "50文字以内で入力してください").optional(),
  tier: z.enum(["community", "streamer", "amateur"], { errorMap: () => ({ message: "大会Tierを選んでください" }) }),
  style: z.enum(["competitive", "streamer"]).default("competitive"),
  // 入力欄はあったが schema に無く、zod が落としていたため送られていなかった
  rank_restriction: z.object({
    min_rank: z.string().optional(),
    max_rank: z.string().optional(),
    rank_type: z.enum(["current", "peak"]).optional(),
  }).optional(),
  rank_mode: z.enum(["range", "points"]).default("range"),
  // 入力のまま持つ（空欄を 0 にしない）。そろっているかは下の superRefine で見る
  rank_points: z.object({
    points: z.record(z.union([z.string(), z.number()])).default({}),
    team_cap: z.union([z.string(), z.number()]).default(""),
  }).optional(),
  registration_start_at: z.string().min(1, "募集開始日時を入力してください"),
  registration_end_at: z.string().min(1, "募集締切日時を入力してください"),
  check_in_start_at: z.string().optional(),
  check_in_end_at: z.string().optional(),
  start_at: z.string().min(1, "大会開始日時を入力してください"),
  end_at: z.string().min(1, "大会終了予定を入力してください"),
  max_teams: z.number({ invalid_type_error: "最大チーム数を選んでください" }).int().min(2)
    .max(64, "最大チーム数は64チームまでです"),
  min_teams: z.number().int().min(2),
  require_team_membership: z.boolean(),
  require_check_in: z.boolean(),
  approval_mode: z.enum(["manual", "auto", "lottery"]),
  format: z.string().min(1),
  bo_format: z.enum(BO_OPTIONS, { errorMap: () => ({ message: "BO形式は BO1・BO3・BO5 から選んでください" }) }),
  // 終盤ラウンドだけ BO を変える場合の指定。空文字は「既定のまま」。触っていないボタンは undefined のまま
  // 入るので値を任意にする（必須のままだと、このステップを開いただけで作成できなかった）
  bo_overrides: z.record(z.enum(["", ...BO_OPTIONS] as const, {
    errorMap: () => ({ message: "BO形式は BO1・BO3・BO5 から選んでください" }),
  }).optional()).optional(),
  seeding_type: z.enum(["auto", "manual"]),
  game_settings: z.record(z.unknown()),
  prize_pool: z.coerce.number().min(0).optional(),
  prize_currency: z.enum(["JPY", "USD"]),
  prizes: z.array(z.object({
    rank_position: z.number(),
    amount: z.coerce.number().min(0),
    currency: z.enum(["JPY", "USD"]),
    description: z.string().optional(),
  })),
  // 賞金以外の景品・副賞。内容の無い行は送らない
  prize_items: z.array(z.object({
    target: z.string().max(50, "対象は50文字までです"),
    content: z.string().max(200, "内容は200文字までです"),
  })).default([]),
  is_streamed: z.boolean(),
  twitch_url: z.string().optional(),
  youtube_url: z.string().optional(),
  discord_invite_url: z.string().optional(),
  sponsors: z.array(z.object({
    name: z.string().max(100),  // スポンサーは任意。名前の無い行は送らない
    logo_url: z.string().optional(),
    website_url: z.string().optional(),
    display_order: z.number(),
  })),
  contact_email: z.string().email("正しいメールアドレスを入力してください").optional().or(z.literal("")),
  contact_discord: z.string().optional(),
  contact_twitter: z.string().optional(),
  visibility: z.enum(["public", "limited", "private"]),
  is_public: z.boolean(),
  analytics_season: z.string().optional(),
  analytics_split: z.string().optional(),
  analytics_tier: z.string().optional(),
  analytics_enabled: z.boolean(),
  player_stats_enabled: z.boolean(),
  ranking_enabled: z.boolean(),
}).refine((d) => d.min_teams <= d.max_teams, {
  message: "最小チーム数は最大チーム数以下にしてください",
  path: ["min_teams"],
}).superRefine((d, ctx) => {
  if (d.rank_mode !== "points") return;
  const ranks = [...(SUPPORTED_GAMES[d.game as SupportedGame]?.ranks ?? [])];
  const issue = pointsIssue(d.rank_restriction, d.rank_points, ranks);
  if (issue) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["rank_points"], message: issue });
});

type FormValues = z.infer<typeof schema>;

const FIELD_LABELS: Record<string, string> = {
  name: "大会名",
  subtitle: "サブタイトル",
  description: "大会説明",
  season: "シーズン",
  split: "スプリット",
  prize_pool: "総賞金",
  game: "ゲーム",
  format: "形式",
  min_teams: "最小チーム数",
  max_teams: "最大チーム数",
  registration_start_at: "募集開始日時",
  registration_end_at: "募集締切日時",
  start_at: "大会開始日時",
  end_at: "大会終了予定",
  contact_email: "連絡先メール",
  tier: "大会Tier",
  style: "大会の種類",
  bo_format: "BO形式",
  bo_overrides: "終盤ラウンドの BO 形式",
  rank_points: "ランクのポイント",
  prizes: "賞金配分",
  prize_items: "景品・副賞",
  sponsors: "スポンサー",
};

// ── UIユーティリティ ──────────────────────────────────────────────────────────
const DRAFT_KEY = "tournament_create_draft";

function Label({ children, required }: { children: React.ReactNode; required?: boolean }) {
  return (
    <label className={o.lb}>
      {children}{required && <span className="ns-req">*</span>}
    </label>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="ns-ferr"><AlertCircle aria-hidden />{message}</p>;
}

function SectionCard({ title, subtitle, children }: {
  title: string; subtitle?: string; children: React.ReactNode;
}) {
  return (
    <section className={a.card2}>
      <h2>{title}</h2>
      {subtitle && <p className={a.lead2}>{subtitle}</p>}
      <div className={o.sec}>{children}</div>
    </section>
  );
}

const inputCls = (err?: boolean) => cn("ns-inp", err && o.bad);

// 034: 大会の種類。選んだ種類の参加の質問が最初から入る（作成後に管理画面の設定で変えられる）
const STYLE_OPTIONS = [
  { value: "competitive", label: "競技向け", desc: "チームの同意と代表の Discord を聞きます" },
  { value: "streamer", label: "ストリーマー向け", desc: "選手ごとに最高ランク・区分・配信先を聞き、ランクのポイントで上限を決められます" },
];

const RANK_MODES = [
  { value: "range", label: "ランクの範囲だけ", desc: "最低〜最高ランクの選手だけが出られます" },
  { value: "points", label: "ポイント制", desc: "ランクごとの点数を合計し、チームの上限を設けます" },
];

// ブラケットを自動生成できる形式だけを出す。スイス式・グループステージ・
// リーグ戦は選べても大会を作れないか、組み合わせを生成できなかった。
const FORMAT_OPTIONS = [
  { value: "single_elimination", label: "シングルエリミネーション", desc: "負けたら終わり" },
  { value: "double_elimination", label: "ダブルエリミネーション", desc: "敗者復活あり" },
  { value: "round_robin", label: "ラウンドロビン", desc: "総当たり戦" },
];

// ── ステップコンテンツ ─────────────────────────────────────────────────────────

function Step1Basic({ control, register, errors }: any) {
  // 選択可能タイトルのみ提示する（SUPPORTED_GAMES には将来用の定義も含まれる）
  const games = (Object.entries(SUPPORTED_GAMES) as [SupportedGame, typeof SUPPORTED_GAMES[SupportedGame]][])
    .filter(([key]) => SELECTABLE_GAMES.some((g) => g.value === key));

  return (
    <>
      <SectionCard title="基本情報" subtitle="大会の基本情報を入力してください">
        <div>
          <Label required>大会名</Label>
          <input {...register("name")} maxLength={200} className={inputCls(!!errors.name)} placeholder="例: VALORANT Japan Championship 2026" />
          <FieldError message={errors.name?.message} />
        </div>
        <div>
          <Label>サブタイトル</Label>
          <input {...register("subtitle")} maxLength={200} className={inputCls()} placeholder="例: Spring Season" />
        </div>
        <div>
          <Label>大会説明</Label>
          <textarea {...register("description")} rows={4} maxLength={5000} className="ns-tarea" placeholder="大会の概要、ルール、参加条件などを記載してください..." />
        </div>
        <div>
          <Label>添付ファイル</Label>
          <p className="ns-hint !mt-0 mb-2">規約・レギュレーション・会場図など（任意）</p>
          <Controller name="attachments" control={control} render={({ field }) => (
            <AttachmentUpload value={field.value ?? []} onChange={field.onChange} />
          )} />
        </div>
      </SectionCard>

      <SectionCard title="画像">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Controller name="thumbnail_url" control={control} render={({ field }) => (
            <ImageUpload value={field.value ?? ""} onChange={field.onChange}
              purpose="team_logo" label="サムネイル画像" aspectRatio="square" />
          )} />
          <Controller name="banner_url" control={control} render={({ field }) => (
            <ImageUpload value={field.value ?? ""} onChange={field.onChange}
              purpose="team_banner" label="バナー画像" aspectRatio="banner" className="flex-1" />
          )} />
        </div>
      </SectionCard>

      <SectionCard title="ゲームタイトル" subtitle="対応タイトルを選択してください">
        <div className={o.opt} data-c="2">
          {games.map(([key, g]) => (
            <label key={key}>
              <input type="radio" {...register("game")} value={key} className="sr-only" />
              <b>{g.label}</b>
            </label>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="大会分類">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>シーズン</Label>
            <input {...register("season")} maxLength={50} className={inputCls(!!errors.season)} placeholder="例: 2026" />
            <FieldError message={errors.season?.message} />
          </div>
          <div>
            <Label>スプリット</Label>
            <input {...register("split")} maxLength={50} className={inputCls(!!errors.split)} placeholder="例: Spring" />
            <FieldError message={errors.split?.message} />
          </div>
        </div>
        <div>
          <Label required>大会の種類</Label>
          <div className={o.opt} data-c="2">
            {STYLE_OPTIONS.map((s) => (
              <label key={s.value}>
                <input type="radio" {...register("style")} value={s.value} className="sr-only" />
                <span><b>{s.label}</b><small>{s.desc}</small></span>
              </label>
            ))}
          </div>
          <p className="ns-hint">参加の質問のひな形が入ります。質問は作成後に「設定」で変えられます</p>
        </div>
        <div>
          <Label required>大会Tier</Label>
          <div className={o.opt} data-c="3">
            {TIER_OPTIONS.map((t) => (
              <label key={t.value}>
                <input type="radio" {...register("tier")} value={t.value} className="sr-only" />
                <span><b>{t.label}</b><small>{t.desc}</small></span>
              </label>
            ))}
          </div>
          <FieldError message={errors.tier?.message} />
        </div>
      </SectionCard>
    </>
  );
}

function Step2Schedule({ register, errors }: any) {
  return (
    <SectionCard title="募集日程" subtitle="各フェーズの日時を設定してください（後から変更可能）">
      {[
        { label: "募集開始日時", field: "registration_start_at", required: true },
        { label: "募集締切日時", field: "registration_end_at", required: true },
        { label: "チェックイン開始", field: "check_in_start_at" },
        { label: "チェックイン終了", field: "check_in_end_at" },
        { label: "大会開始日時", field: "start_at", required: true },
        { label: "大会終了予定", field: "end_at", required: true },
      ].map(({ label, field, required }) => (
        <div key={field}>
          <Label required={required}>{label}</Label>
          <input type="datetime-local" {...register(field)} className={inputCls(!!errors[field])} />
          <FieldError message={errors[field]?.message} />
        </div>
      ))}
      <p className="ns-msg">
        <Info aria-hidden />
        <span><span className="ns-req !ml-0">*</span> は必須。日程に応じてステータス（受付→開催中→終了）が自動更新されます。</span>
      </p>
    </SectionCard>
  );
}

function Step3Entry({ register, control, watch, errors }: any) {
  const game = watch("game") as SupportedGame;
  const gameData = SUPPORTED_GAMES[game] || SUPPORTED_GAMES.VALORANT;
  const ranks = gameData.ranks as unknown as string[];
  const rankMode = watch("rank_mode") as string;
  const range = rankRange(watch("rank_restriction"), ranks);

  return (
    <>
      <SectionCard title="チーム数設定">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label required>最大チーム数</Label>
            <Controller name="max_teams" control={control} render={({ field }) => (
              <div className={o.bsel}>
                {[4, 8, 16, 32, 64].map((n) => (
                  <button key={n} type="button" onClick={() => field.onChange(n)} aria-pressed={field.value === n}>
                    {n}
                  </button>
                ))}
              </div>
            )} />
            <FieldError message={errors.max_teams?.message} />
          </div>
          <div>
            <Label required>最小チーム数</Label>
            <input type="number" {...register("min_teams", { valueAsNumber: true })}
              className={inputCls(!!errors.min_teams)} min={2} />
            <FieldError message={errors.min_teams?.message} />
          </div>
        </div>
      </SectionCard>

      <SectionCard title="ランク制限" subtitle={`${gameData.label} のランクで制限できます`}>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>最低ランク</Label>
            <NightSelect {...register("rank_restriction.min_rank")}>
              <option value="">制限なし</option>
              {ranks.map((r) => <option key={r} value={r}>{r}</option>)}
            </NightSelect>
          </div>
          <div>
            <Label>最高ランク</Label>
            <NightSelect {...register("rank_restriction.max_rank")}>
              <option value="">制限なし</option>
              {ranks.map((r) => <option key={r} value={r}>{r}</option>)}
            </NightSelect>
          </div>
        </div>
        <div>
          <Label>ランク参照</Label>
          <NightSelect {...register("rank_restriction.rank_type")}>
            <option value="current">現在ランク</option>
            <option value="peak">最高ランク</option>
          </NightSelect>
        </div>
        {game === "VALORANT" && (
          <div>
            <Label>制限の方式</Label>
            <div className={o.opt} data-c="2">
              {RANK_MODES.map((m) => (
                <label key={m.value}>
                  <input type="radio" {...register("rank_mode")} value={m.value} className="sr-only" />
                  <span><b>{m.label}</b><small>{m.desc}</small></span>
                </label>
              ))}
            </div>
          </div>
        )}
        {game === "VALORANT" && rankMode === "points" && (
          <Controller name="rank_points" control={control} render={({ field }) => {
            const rp = field.value ?? { points: {}, team_cap: "" };
            const bad = !!errors.rank_points;
            const empty = (v: unknown) => v === "" || v == null;
            return (
              <div className={o.ptsb}>
                <div>
                  <Label required>ランクごとの点数</Label>
                  <div className={o.ptsg}>
                    {range.map((r) => (
                      <label key={r}>
                        {r}
                        <input type="number" inputMode="numeric" min={0} max={1000} placeholder="点"
                          value={rp.points?.[r] ?? ""} onBlur={field.onBlur}
                          onChange={(e) => field.onChange({ ...rp, points: { ...rp.points, [r]: e.target.value } })}
                          className={cn(inputCls(bad && empty(rp.points?.[r])), o.amt)} />
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <Label required>チームの合計の上限</Label>
                  <div className="flex items-center gap-3">
                    <input type="number" inputMode="numeric" min={0} placeholder="例: 40"
                      value={rp.team_cap ?? ""} onBlur={field.onBlur}
                      onChange={(e) => field.onChange({ ...rp, team_cap: e.target.value })}
                      className={cn(inputCls(bad && empty(rp.team_cap)), o.amt, o.capw)} />
                    <span className="text-sm text-[var(--mute)]">点まで</span>
                  </div>
                </div>
                <FieldError message={errors.rank_points?.message} />
                <p className="ns-hint !mt-0">
                  選手が参加の申請で答えたランク（自己申告）の点数を、チームの先発と控えで合計し、上限を超える名簿は受け付けません。
                  申告が正しいかは、運営が参加者一覧の「ランク確認済み」で確かめます。点数は作成後も「設定」で変えられます。
                </p>
              </div>
            );
          }} />
        )}
      </SectionCard>

      <SectionCard title="参加承認" subtitle="申請を受けた時の扱いを選択します">
        <div className={o.opt}>
          {[
            { value: "manual", label: "手動承認", desc: "申請ごとに主催者が承認・却下する" },
            { value: "auto", label: "自動承認（先着順）", desc: "申請時に即時承認。定員に達した後の申請は補欠になる" },
            { value: "lottery", label: "自動承認（抽選）", desc: "受付終了時に申請チームから無作為に定員分を当選させる" },
          ].map((m) => (
            <label key={m.value}>
              <input type="radio" {...register("approval_mode")} value={m.value} className="sr-only" />
              <span><b>{m.label}</b><small>{m.desc}</small></span>
            </label>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="その他制限">
        <div>
          <label className={cn("ns-chk", o.ckc)}>
            <input type="checkbox" {...register("require_team_membership")} />
            <span><b>チーム所属を必須にする</b><small>プラットフォームに登録されたチームのみ参加可能</small></span>
          </label>
          <label className={cn("ns-chk", o.ckc)}>
            <input type="checkbox" {...register("require_check_in")} />
            <span><b>チェックインを必須にする</b><small>大会当日のチェックインでシード確定</small></span>
          </label>
        </div>
      </SectionCard>
    </>
  );
}

function Step4Format({ register, control, errors }: any) {
  // 終盤から数えた位置で持つ。参加チーム数が変わっても「決勝」の意味がずれない。
  const BO_ROUND_OPTIONS = [
    { key: "final", label: "決勝" },
    { key: "semifinal", label: "準決勝" },
    { key: "quarterfinal", label: "準々決勝" },
  ];
  return (
    <>
      <SectionCard title="トーナメント形式">
        <div className={o.opt}>
          {FORMAT_OPTIONS.map((f) => (
            <label key={f.value}>
              <input type="radio" {...register("format")} value={f.value} className="sr-only" />
              <span><b>{f.label}</b><small>{f.desc}</small></span>
            </label>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="BO形式" subtitle="全試合の既定値です">
        <Controller name="bo_format" control={control} render={({ field }) => (
          <div className={o.bsel} data-fill>
            {BO_OPTIONS.map((bo) => (
              <button key={bo} type="button" onClick={() => field.onChange(bo)} aria-pressed={field.value === bo}>
                {bo}
              </button>
            ))}
          </div>
        )} />
        <FieldError message={errors.bo_format?.message} />
      </SectionCard>

      <SectionCard title="終盤ラウンドの BO 形式" subtitle="決勝だけ長くする場合に設定します（任意）">
        <div>
          {BO_ROUND_OPTIONS.map((r) => (
            <Controller key={r.key} name={`bo_overrides.${r.key}`} control={control}
              render={({ field }) => (
                <div className={o.bor}>
                  <span>{r.label}</span>
                  <div className={o.bsel} data-fill data-sm>
                    <button type="button" onClick={() => field.onChange("")} aria-pressed={!field.value}>
                      既定のまま
                    </button>
                    {BO_OPTIONS.map((bo) => (
                      <button key={bo} type="button" onClick={() => field.onChange(bo)} aria-pressed={field.value === bo}>
                        {bo}
                      </button>
                    ))}
                  </div>
                </div>
              )} />
          ))}
        </div>
        <p className="ns-hint">
          「決勝のみ BO3」なら決勝だけ、「準決勝から BO3」なら決勝と準決勝の両方を
          BO3 にしてください。該当ラウンドが無い規模の大会では無視されます。
        </p>
      </SectionCard>

      <SectionCard title="シード設定">
        <Controller name="seeding_type" control={control} render={({ field }) => (
          <div className={o.opt} data-c="2">
            {[
              { value: "auto", label: "自動シード", desc: "ランダムまたはランキングで自動設定" },
              { value: "manual", label: "手動シード", desc: "主催者が手動でシードを設定" },
            ].map((s) => (
              <label key={s.value}>
                <input type="radio" value={s.value} checked={field.value === s.value}
                  onChange={() => field.onChange(s.value)} className="sr-only" />
                <span><b>{s.label}</b><small>{s.desc}</small></span>
              </label>
            ))}
          </div>
        )} />
      </SectionCard>
    </>
  );
}

function Step5Game({ control, watch }: any) {
  const game = watch("game") as SupportedGame;
  const gameData = SUPPORTED_GAMES[game] || SUPPORTED_GAMES.VALORANT;
  const maps = gameData.maps as unknown as string[];
  const servers = gameData.servers as unknown as string[];

  const toggleMap = (map: string, field: any) => {
    const current = field.value?.map_pool ?? [];
    const next = current.includes(map) ? current.filter((m: string) => m !== map) : [...current, map];
    field.onChange({ ...field.value, map_pool: next });
  };

  return (
    <>
      {(game === "VALORANT" || game === "CS2" || game === "LOL") && (
        <SectionCard title="サーバー設定">
          <div>
            <Label>使用サーバー</Label>
            <Controller name="game_settings" control={control} render={({ field }) => (
              <NightSelect value={field.value?.server ?? ""} onChange={(e) => field.onChange({ ...field.value, server: e.target.value })}>
                {servers.map((s) => <option key={s} value={s}>{s}</option>)}
              </NightSelect>
            )} />
          </div>
        </SectionCard>
      )}

      {(game === "VALORANT" || game === "CS2") && maps.length > 0 && (
        <SectionCard title="マッププール" subtitle="使用するマップを選択してください">
          <Controller name="game_settings" control={control} render={({ field }) => (
            <div className={o.maps}>
              {maps.map((map) => {
                const isSelected = (field.value?.map_pool ?? []).includes(map);
                return (
                  <button key={map} type="button" onClick={() => toggleMap(map, field)} aria-pressed={isSelected}>
                    {isSelected && <Check aria-hidden />}
                    {map}
                  </button>
                );
              })}
            </div>
          )} />
        </SectionCard>
      )}

      {game === "VALORANT" && (
        <SectionCard title="VALORANT固有設定">
          <div>
            <Label>Ban/Pickルール</Label>
            <Controller name="game_settings" control={control} render={({ field }) => (
              <NightSelect value={field.value?.ban_pick_format ?? "team_veto"} onChange={(e) => field.onChange({ ...field.value, ban_pick_format: e.target.value })}>
                <option value="none">なし</option>
                <option value="team_veto">チームVeto（交互）</option>
                <option value="organizer_pick">主催者指定</option>
                <option value="blind_pick">ブラインドピック</option>
              </NightSelect>
            )} />
          </div>
          <div>
            <Label>オーバータイムルール</Label>
            <Controller name="game_settings" control={control} render={({ field }) => (
              <NightSelect value={field.value?.overtime_rule ?? "sudden_death"} onChange={(e) => field.onChange({ ...field.value, overtime_rule: e.target.value })}>
                <option value="sudden_death">サドンデス</option>
                <option value="best_of_3">ベスト・オブ・3</option>
                <option value="unlimited">無制限</option>
              </NightSelect>
            )} />
          </div>
        </SectionCard>
      )}

      {game === "CS2" && (
        <SectionCard title="CS2固有設定">
          <label className="ns-chk">
            <Controller name="game_settings" control={control} render={({ field }) => (
              <input type="checkbox" checked={field.value?.knife_round ?? true}
                onChange={(e) => field.onChange({ ...field.value, knife_round: e.target.checked })} />
            )} />
            <span>ナイフラウンドあり</span>
          </label>
        </SectionCard>
      )}

      {game === "APEX" && (
        <SectionCard title="Apex固有設定">
          <div className="grid grid-cols-3 gap-4">
            {[
              { label: "マッチポイント", field: "match_point", default: 50 },
              { label: "ラウンド数", field: "rounds", default: 6 },
              { label: "ロビー数", field: "lobbies", default: 1 },
            ].map(({ label, field: f, default: def }) => (
              <div key={f}>
                <Label>{label}</Label>
                <Controller name="game_settings" control={control} render={({ field }) => (
                  <input type="number" value={field.value?.[f] ?? def}
                    onChange={(e) => field.onChange({ ...field.value, [f]: Number(e.target.value) })}
                    className={inputCls()} min={1} />
                )} />
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </>
  );
}

function Step6Prize({ control, watch, register, errors }: any) {
  const { fields, append, remove } = useFieldArray({ control, name: "prizes" });
  const items = useFieldArray({ control, name: "prize_items" });
  const currency = watch("prize_currency");
  // 金額は大きく太く（14px の細字では桁が読みにくかった）
  const amountCls = cn(inputCls(), o.amt);

  return (
    <>
      <SectionCard title="賞金総額">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>総賞金</Label>
            <Controller name="prize_pool" control={control} render={({ field }) => (
              <input type="number" value={field.value ?? ""} onChange={(e) => field.onChange(Number(e.target.value))}
                className={amountCls} placeholder="0" min={0} />
            )} />
          </div>
          <div>
            <Label>通貨</Label>
            <Controller name="prize_currency" control={control} render={({ field }) => (
              <NightSelect {...field}>
                <option value="JPY">JPY（円）</option>
                <option value="USD">USD（ドル）</option>
              </NightSelect>
            )} />
          </div>
        </div>
      </SectionCard>

      <SectionCard title="賞金配分" subtitle="順位ごとの賞金を設定してください">
        {fields.length > 0 && (
          <div>
            {fields.map((field, idx) => (
              <div key={field.id} className={o.prow}>
                <b>{idx + 1}位</b>
                <Controller name={`prizes.${idx}.amount`} control={control} render={({ field: f }) => (
                  <input type="number" value={f.value} onChange={(e) => f.onChange(Number(e.target.value))}
                    className={amountCls} placeholder="金額" min={0} aria-label={`${idx + 1}位の金額`} />
                )} />
                <span>{currency}</span>
                <Controller name={`prizes.${idx}.description`} control={control} render={({ field: f }) => (
                  <input {...f} className={inputCls()} placeholder="説明（任意）" aria-label={`${idx + 1}位の説明`} />
                )} />
                <button type="button" onClick={() => remove(idx)} className={o.ibt} data-del aria-label="削除">
                  <Trash2 aria-hidden />
                </button>
              </div>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => append({ rank_position: fields.length + 1, amount: 0, currency: currency as "JPY" | "USD" })}
          className={o.dz}
        >
          <Plus aria-hidden />
          賞金を追加
        </button>
      </SectionCard>

      <SectionCard title="景品・副賞" subtitle="賞金以外の賞品があれば入れてください（任意）。大会ページの賞金の下に出ます">
        {items.fields.length > 0 && (
          <div>
            {items.fields.map((field, idx) => (
              <div key={field.id} className={o.irow}>
                <input {...register(`prize_items.${idx}.target`)} aria-label="対象"
                  className={inputCls(!!errors.prize_items?.[idx]?.target)} placeholder="例: 優勝 / MVP" />
                <div>
                  <input {...register(`prize_items.${idx}.content`)} aria-label="内容"
                    className={inputCls(!!errors.prize_items?.[idx]?.content)} placeholder="例: ゲーミングマウス（人数分）" />
                  <FieldError message={errors.prize_items?.[idx]?.target?.message ?? errors.prize_items?.[idx]?.content?.message} />
                </div>
                <button type="button" onClick={() => items.remove(idx)} aria-label="削除" className={cn(o.ibt, "mt-1.5")} data-del>
                  <Trash2 aria-hidden />
                </button>
              </div>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => items.append({ target: "", content: "" })}
          className={o.dz}
        >
          <Gift aria-hidden />
          景品を追加
        </button>
      </SectionCard>
    </>
  );
}

function Step7Stream({ register, watch }: any) {
  const isStreamed = watch("is_streamed");
  return (
    <SectionCard title="配信情報" subtitle="大会の配信設定をしてください">
      <label className={cn("ns-chk", o.ckc)}>
        <input type="checkbox" {...register("is_streamed")} />
        <span><b>配信を行う</b><small>Twitch・YouTubeで配信する場合はチェック</small></span>
      </label>

      {isStreamed && (
        <>
          <div>
            <Label>Twitch URL</Label>
            <input {...register("twitch_url")} className={inputCls()} placeholder="https://twitch.tv/channel" />
          </div>
          <div>
            <Label>YouTube URL</Label>
            <input {...register("youtube_url")} className={inputCls()} placeholder="https://youtube.com/live/..." />
          </div>
        </>
      )}
    </SectionCard>
  );
}

function Step8Discord({ register }: any) {
  return (
    <SectionCard title="Discord">
      <div>
        <Label>Discord招待URL</Label>
        <input {...register("discord_invite_url")} className={inputCls()} placeholder="https://discord.gg/..." />
      </div>
    </SectionCard>
  );
}

function Step9Sponsors({ control, register }: any) {
  const { fields, append, remove } = useFieldArray({ control, name: "sponsors" });
  return (
    <SectionCard title="スポンサー" subtitle="スポンサーがいる場合だけ登録してください（任意）。名前の無い行は保存しません">
      {fields.length > 0 && (
        <div>
          {fields.map((field, idx) => (
            <div key={field.id} className={o.spb}>
              <header>
                <span>スポンサー {idx + 1}</span>
                <button type="button" onClick={() => remove(idx)} className={o.ibt} data-del aria-label={`スポンサー ${idx + 1} を削除`}>
                  <Trash2 aria-hidden />
                </button>
              </header>
              <div>
                <Label>スポンサー名</Label>
                <input {...register(`sponsors.${idx}.name`)} className={inputCls()} placeholder="株式会社〇〇" />
              </div>
              <Controller name={`sponsors.${idx}.logo_url`} control={control} render={({ field }) => (
                <ImageUpload value={field.value ?? ""} onChange={field.onChange}
                  purpose="team_logo" label="ロゴ画像" aspectRatio="square" />
              )} />
              <div>
                <Label>WebサイトURL</Label>
                <input {...register(`sponsors.${idx}.website_url`)} className={inputCls()} placeholder="https://example.com" />
              </div>
            </div>
          ))}
        </div>
      )}
      <button type="button"
        onClick={() => append({ name: "", logo_url: "", website_url: "", display_order: fields.length })}
        className={o.dz}>
        <Plus aria-hidden />スポンサーを追加
      </button>
    </SectionCard>
  );
}

function Step10Contact({ register, errors }: any) {
  return (
    <SectionCard title="問い合わせ" subtitle="参加者からの問い合わせ先を設定してください">
      <div>
        <Label>メールアドレス</Label>
        <input type="email" {...register("contact_email")} className={inputCls(!!errors.contact_email)} placeholder="contact@example.com" />
        <FieldError message={errors.contact_email?.message} />
      </div>
      <div>
        <Label>Discord</Label>
        <input {...register("contact_discord")} className={inputCls()} placeholder="username" />
      </div>
      <div>
        <Label>X (Twitter)</Label>
        <input {...register("contact_twitter")} className={inputCls()} placeholder="@handle" />
      </div>
    </SectionCard>
  );
}

function Step11Visibility({ register }: any) {
  return (
    <SectionCard title="公開設定">
      <div className={o.opt} data-plain>
        {[
          { value: "public", label: "公開", desc: "誰でも大会を見つけられます", icon: "🌐" },
          { value: "limited", label: "限定公開", desc: "一覧・検索に表示されず、URL を知っている人だけが見られます", icon: "🔗" },
          { value: "private", label: "非公開", desc: "一覧・検索・ホームに表示されません", icon: "🔒" },
        ].map((v) => (
          <label key={v.value}>
            <input type="radio" {...register("visibility")} value={v.value} className="sr-only" />
            <span className={o.emo} aria-hidden>{v.icon}</span>
            <span><b>{v.label}</b><small>{v.desc}</small></span>
            <Check aria-hidden />
          </label>
        ))}
      </div>
    </SectionCard>
  );
}

function Step12Analytics({ register }: any) {
  return (
    <SectionCard title="分析設定" subtitle="ランキング・統計データの収集設定">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label>シーズン</Label>
          <input {...register("analytics_season")} className={inputCls()} placeholder="2026" />
        </div>
        <div>
          <Label>スプリット</Label>
          <input {...register("analytics_split")} className={inputCls()} placeholder="Spring" />
        </div>
      </div>
      <div>
        {[
          { field: "ranking_enabled", label: "ランキング集計", desc: "この大会の結果をランキングに反映する" },
          { field: "player_stats_enabled", label: "プレイヤー統計", desc: "個人統計データを収集・表示する" },
          { field: "analytics_enabled", label: "アナリティクス", desc: "詳細な統計分析を有効にする" },
        ].map(({ field, label, desc }) => (
          <label key={field} className={cn("ns-chk", o.ckc)}>
            <input type="checkbox" {...register(field)} />
            <span><b>{label}</b><small>{desc}</small></span>
          </label>
        ))}
      </div>
    </SectionCard>
  );
}

// ── メインコンポーネント ────────────────────────────────────────────────────────
export default function TournamentCreatePage() {
  const { ready, authed } = useRequireAuth("organizer");
  const router = useRouter();
  const qc = useQueryClient();

  const [currentStep, setCurrentStep] = useState(0);
  // 一度開いて離れたステップ。ここに入ったステップだけ、サイドバーに緑か赤の印を付ける
  const [left, setLeft] = useState<Set<number>>(() => new Set());
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // ドラフト読み込み
  const loadDraft = (): Partial<FormValues> => {
    try {
      const stored = localStorage.getItem(DRAFT_KEY);
      return stored ? JSON.parse(stored) : {};
    } catch { return {}; }
  };

  const {
    register, handleSubmit, control, watch, trigger, setError, formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    // 一度触った欄は入力のたびに確かめ直す（直したのに赤いまま、にしない）
    mode: "onTouched",
    defaultValues: { ...(DEFAULT_FORM_VALUES as any), ...loadDraft() },
  });

  const formValues = watch();

  // Autosave: localStorage + backend
  const autoSave = useCallback((values: FormValues) => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(values));
    setSavedAt(new Date());
  }, []);

  useEffect(() => {
    clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => autoSave(formValues as FormValues), 1500);
    return () => clearTimeout(saveTimeoutRef.current);
  }, [formValues, autoSave]);

  // datetime-local（ローカル時刻・空可）→ ISO(UTC)。空はundefinedで送らない。
  const toIso = (v?: string) => {
    if (!v) return undefined;
    const d = new Date(v);
    return isNaN(d.getTime()) ? undefined : d.toISOString();
  };

  const create = useMutation({
    mutationFn: async (values: FormValues) => {
      const res = await tournamentApi.create({
        name: values.name,
        game: values.game as any,
        format: values.format,
        max_teams: values.max_teams,
        description: values.description,
        attachments: values.attachments,
        prize_pool: values.prize_pool,
        registration_start_at: toIso(values.registration_start_at),
        registration_end_at: toIso(values.registration_end_at),
        check_in_start_at: toIso(values.check_in_start_at),
        check_in_end_at: toIso(values.check_in_end_at),
        start_at: toIso(values.start_at),
        end_at: toIso(values.end_at),
        require_check_in: values.require_check_in,
        approval_mode: values.approval_mode,
        is_public: values.is_public,
        style: values.style ?? "competitive",
        rank_restriction: values.rank_restriction?.min_rank || values.rank_restriction?.max_rank
          ? values.rank_restriction : undefined,
        rank_points: values.rank_mode === "points" && values.game === "VALORANT"
          ? rankPointsPayload(values.rank_restriction, values.rank_points, [...SUPPORTED_GAMES.VALORANT.ranks])
          : undefined,
        rules: {
          bo_format: values.bo_format,
          // 空文字（既定のまま）は送らない
          bo_overrides: Object.fromEntries(
            Object.entries(values.bo_overrides ?? {}).filter(([, v]) => v),
          ),
          seeding_type: values.seeding_type,
          game_settings: values.game_settings,
          tier: values.tier,
          subtitle: values.subtitle,
          thumbnail_url: values.thumbnail_url,
          banner_url: values.banner_url,
          season: values.season,
          split: values.split,
          // 画面の「N位」と同じ順に振り直す（追加した時点の番号のままだと、行を消したあと順位が飛んでいた）
          prizes: values.prizes.map((p, i) => ({ ...p, rank_position: i + 1 })),
          prize_items: values.prize_items
            .map((p) => ({ target: p.target.trim(), content: p.content.trim() }))
            .filter((p) => p.content),
          sponsors: values.sponsors.filter((s) => s.name.trim()),
          stream: {
            is_streamed: values.is_streamed,
            twitch_url: values.twitch_url,
            youtube_url: values.youtube_url,
          },
          discord: {
            invite_url: values.discord_invite_url,
          },
          contact: {
            email: values.contact_email,
            discord: values.contact_discord,
            twitter: values.contact_twitter,
          },
          visibility: values.visibility,
          analytics: {
            enabled: values.analytics_enabled,
            player_stats: values.player_stats_enabled,
            ranking: values.ranking_enabled,
          },
        },
      });
      localStorage.removeItem(DRAFT_KEY);
      return res;
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["tournaments", "mine"] });
      router.push(`/organizer/tournaments/${res.data.id}`);
    },
    // サーバーが欄の不備を返したら、画面の確かめと同じくその欄・サイドバーの赤・上の一覧に出す
    onError: (err) => {
      const mapped = err instanceof ApiError
        ? err.fields.flatMap((f) => { const key = formFieldOf(f.field); return key ? [{ key, message: f.message }] : []; })
        : [];
      mapped.forEach(({ key, message }) => setError(key as keyof FormValues, { type: "server", message }));
      if (mapped.length) setLeft(new Set(FORM_STEPS.map((_, i) => i)));
    },
  });

  const steps = FORM_STEPS;
  const totalSteps = steps.length;
  const progress = ((currentStep + 1) / totalSteps) * 100;

  const stepProps = { register, control, watch, errors };

  // 離れるステップの欄を確かめる。進むのは止めず、未入力はサイドバーの赤と上の警告で知らせる
  const goTo = (to: number) => {
    void trigger([...steps[currentStep].fields] as (keyof FormValues)[]);
    setLeft((s) => new Set(s).add(currentStep));
    setCurrentStep(to);
  };
  const errorKeys = Object.keys(errors);
  // 上の帯には、欄に割り当てられなかったことだけを出す（欄の不備は下の一覧へ）
  const createErr = create.error;
  const createMsg = createErr instanceof ApiError && createErr.fields.length
    ? createErr.fields.filter((f) => !formFieldOf(f.field)).map((f) => (f.field ? `${f.field}：` : "") + f.message).join(" / ")
    : createErr?.message;
  const badSteps = steps
    .map((s, idx) => ({ idx, label: s.label, keys: (s.fields as readonly string[]).filter((f) => errorKeys.includes(f)) }))
    .filter((b) => b.keys.length > 0 && b.idx !== currentStep && left.has(b.idx));

  const STEP_COMPONENTS = [
    <Step1Basic key="1" {...stepProps} />,
    <Step2Schedule key="2" {...stepProps} />,
    <Step3Entry key="3" {...stepProps} />,
    <Step4Format key="4" {...stepProps} />,
    <Step5Game key="5" {...stepProps} />,
    <Step6Prize key="6" {...stepProps} />,
    <Step7Stream key="7" {...stepProps} />,
    <Step8Discord key="8" {...stepProps} />,
    <Step9Sponsors key="9" {...stepProps} />,
    <Step10Contact key="10" {...stepProps} />,
    <Step11Visibility key="11" {...stepProps} />,
    <Step12Analytics key="12" {...stepProps} />,
  ];

  // フックを全部呼んだ後で抜ける（途中で return するとログアウト時にフック数が変わって落ちる）
  if (!ready || !authed) return null;

  return (
    <div>
      <PageHero
        img={PHOTO.confetti}
        imgPos="center 40%"
        height={270}
        eyebrow={<><Trophy aria-hidden className="h-3.5 w-3.5" />CREATE TOURNAMENT</>}
        title="大会を作成"
        sub={<>{steps[currentStep].label}{savedAt && <em className={o.saved}>・自動保存済み</em>}</>}
        actions={<button type="button" onClick={() => router.back()} className="ns-btn-line">キャンセル</button>}
      />

      <div className={cn("ns-pad", o.wide)}>
        <div className={o.wzbar} role="progressbar" aria-label="入力の進み具合"
          aria-valuemin={1} aria-valuemax={totalSteps} aria-valuenow={currentStep + 1}>
          <i style={{ width: `${progress}%` }} />
        </div>

        <div className={o.wz}>
          <nav className={o.wzs} aria-label="入力のステップ">
            {steps.map((step, idx) => {
              const st = stepStatus(idx, currentStep, left, errorKeys);
              return (
                <button
                  key={step.id}
                  type="button"
                  data-s={st}
                  onClick={() => idx !== currentStep && goTo(idx)}
                  aria-current={st === "active" ? "step" : undefined}
                >
                  <i>{st === "done" ? <Check aria-hidden /> : st === "error" ? "!" : idx + 1}</i>
                  {step.label}
                  {st === "error" && <small>未入力</small>}
                </button>
              );
            })}
          </nav>

          {/* 画面の確かめで止めたときは、前回のサーバーの失敗を残さない（一覧と食い違って見えるため） */}
          <form className={o.wzm} onSubmit={handleSubmit((v) => create.mutate(v), () => { create.reset(); setLeft(new Set(steps.map((_, i) => i))); })}>
            {createMsg && (
              <p role="alert" className="ns-msg" data-tone="err">
                <AlertCircle aria-hidden />
                <span>大会を作成できませんでした。{createMsg}</span>
              </p>
            )}

            {badSteps.length > 0 && (
              <div role="alert" className={o.esum}>
                <p><AlertCircle aria-hidden /> 未入力・不備の項目があります</p>
                <ul>
                  {badSteps.map((b) => (
                    <li key={b.idx}>
                      <button type="button" onClick={() => goTo(b.idx)}>{b.label}</button>
                      {b.keys.map((k) => `${FIELD_LABELS[k] ?? k}：${(errors as Record<string, { message?: string }>)[k]?.message ?? "入力してください"}`).join(" / ")}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {STEP_COMPONENTS[currentStep]}

            {/* ナビゲーション */}
            <div className={o.wznav}>
              <button
                type="button"
                onClick={() => currentStep > 0 ? goTo(currentStep - 1) : router.back()}
                className="ns-btn-line"
              >
                <ChevronLeft aria-hidden />
                {currentStep === 0 ? "キャンセル" : "前へ"}
              </button>

              <span>{currentStep + 1} / {totalSteps}</span>

              {currentStep < totalSteps - 1 ? (
                <button type="button" onClick={() => goTo(currentStep + 1)} className="ns-btn ns-btn-sm">
                  次へ <ChevronRight aria-hidden />
                </button>
              ) : (
                <button type="submit" disabled={isSubmitting || create.isPending} className="ns-btn ns-btn-sm">
                  <Trophy aria-hidden />
                  {create.isPending ? "作成中..." : "大会を作成する"}
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
