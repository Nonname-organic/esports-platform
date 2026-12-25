"use client";

import { forwardRef, use, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useFieldArray, Controller } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ChevronRight, Gift, Loader2, Pencil, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { tournamentApi } from "@/features/tournaments/api/tournament-api";
import { useTournamentPermissions } from "@/features/tournament-staff/api/staff-api";
import { ImageUpload } from "@/components/image-upload";
import { AttachmentUpload } from "@/components/attachment-upload";
import { cn } from "@/lib/utils";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import { NightSelect } from "@/components/night/night-select";
import a from "@/components/night/acct.module.css";
import o from "@/components/night/org.module.css";
import { BO_OPTIONS, SUPPORTED_GAMES, TIER_OPTIONS, type PrizeItem } from "@/types/tournament-create";
import { DEFAULT_COLORS, themeForSave } from "@/features/tournaments/components/bracket/theme";
import type { BracketTheme, TournamentAttachment } from "@/types/tournament";

function toLocalInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function toIso(local?: string): string | undefined {
  if (!local) return undefined;
  const d = new Date(local);
  return isNaN(d.getTime()) ? undefined : d.toISOString();
}
/** 未入力(空文字)は「変更なし」ではなく明示的に消せるよう空文字のまま送る */
function orEmpty(v?: string | null): string {
  return v ?? "";
}

// ブラケットを自動生成できる形式だけを出す（作成画面と同じ）
const FORMAT_OPTIONS = [
  { value: "single_elimination", label: "シングルエリミネーション" },
  { value: "double_elimination", label: "ダブルエリミネーション" },
  { value: "round_robin", label: "ラウンドロビン" },
];

const VISIBILITY_OPTIONS = [
  { value: "public", label: "公開" },
  { value: "limited", label: "限定公開（URLを知っている人のみ）" },
  { value: "private", label: "非公開（一覧・検索に表示しない）" },
];

interface PrizeRow { rank_position: number; amount: number | string; currency: string; description?: string }
interface SponsorRow { name: string; logo_url?: string; website_url?: string; display_order: number }

interface FormValues {
  // 基本情報
  name: string;
  subtitle: string;
  description: string;
  thumbnail_url: string;
  banner_url: string;
  attachments: TournamentAttachment[];
  season: string;
  split: string;
  tier: string;
  // スケジュール
  registration_start_at: string;
  registration_end_at: string;
  check_in_start_at: string;
  check_in_end_at: string;
  start_at: string;
  end_at: string;
  // 参加条件
  max_teams: number | string;
  min_teams: number | string;
  require_team_membership: boolean;
  require_check_in: boolean;
  approval_mode: string;
  min_age: number | string;
  max_age: number | string;
  min_rank: string;
  max_rank: string;
  // 大会形式
  format: string;
  bo_format: string;
  /** 終盤ラウンドのBO上書き（final / semifinal / quarterfinal） */
  bo_overrides?: Record<string, string>;
  seeding_type: string;
  // 競技設定
  server: string;
  map_pool: string;
  ban_pick_format: string;
  overtime_rule: string;
  // 賞金
  prize_pool: number | string;
  prize_currency: string;
  prizes: PrizeRow[];
  prize_items: PrizeItem[];
  // 配信
  is_streamed: boolean;
  twitch_url: string;
  youtube_url: string;
  // Discord
  discord_invite_url: string;
  // スポンサー
  sponsors: SponsorRow[];
  // 問い合わせ
  contact_email: string;
  contact_discord: string;
  contact_twitter: string;
  // 公開設定
  visibility: string;
  is_public: boolean;
  // 分析設定
  analytics_enabled: boolean;
  player_stats_enabled: boolean;
  ranking_enabled: boolean;
  // トーナメント表のデザイン（rules.bracket_theme）
  bracket_theme: Record<keyof BracketTheme, string>;
}

export default function TournamentEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const qc = useQueryClient();

  const { data: t, isLoading } = useQuery({
    queryKey: ["tournament", id],
    queryFn: () => tournamentApi.get(id),
    select: (res) => res.data,
  });
  // 大会スタッフは任された範囲だけ。デザインだけを任された人にはデザインの欄だけを出し、デザインだけを送る
  const perms = useTournamentPermissions(id);
  const full = perms.can("info");

  const { register, handleSubmit, reset, control, watch, setValue, formState: { isSubmitting } } =
    useForm<FormValues>({ defaultValues: { prizes: [], prize_items: [], sponsors: [], attachments: [] } });

  const prizeFields = useFieldArray({ control, name: "prizes" });
  const itemFields = useFieldArray({ control, name: "prize_items" });
  const sponsorFields = useFieldArray({ control, name: "sponsors" });

  const update = useMutation({
    mutationFn: (data: Parameters<typeof tournamentApi.update>[1]) => tournamentApi.update(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tournament", id] });
      router.push(`/organizer/tournaments/${id}`);
    },
  });

  // 既存値の読み戻し（拡張項目は rules JSON に入っている）
  useEffect(() => {
    // 欄は権限が分かってから描くので、読み戻しもその後に行う（描く前に入れると欄に値が入らない）
    if (!t || !perms.loaded) return;
    const r = (t.rules ?? {}) as Record<string, any>;
    const gs = (r.game_settings ?? {}) as Record<string, any>;
    const stream = (r.stream ?? {}) as Record<string, any>;
    const discord = (r.discord ?? {}) as Record<string, any>;
    const contact = (r.contact ?? {}) as Record<string, any>;
    const analytics = (r.analytics ?? {}) as Record<string, any>;
    const age = (t.age_restriction ?? {}) as Record<string, any>;
    const rank = (t.rank_restriction ?? {}) as Record<string, any>;

    reset({
      name: t.name,
      subtitle: orEmpty(t.subtitle ?? r.subtitle),
      description: orEmpty(t.description),
      thumbnail_url: orEmpty(t.thumbnail_url ?? r.thumbnail_url),
      banner_url: orEmpty(t.banner_url ?? r.banner_url),
      attachments: t.attachments ?? [],
      season: orEmpty(t.season ?? r.season),
      split: orEmpty(t.split ?? r.split),
      tier: t.tier ?? r.tier ?? "community",
      registration_start_at: toLocalInput(t.registration_start_at),
      registration_end_at: toLocalInput(t.registration_end_at),
      check_in_start_at: toLocalInput(t.check_in_start_at),
      check_in_end_at: toLocalInput(t.check_in_end_at),
      start_at: toLocalInput(t.start_at),
      end_at: toLocalInput(t.end_at),
      max_teams: t.max_teams ?? "",
      min_teams: t.min_teams ?? "",
      require_team_membership: t.require_team_membership ?? false,
      require_check_in: t.require_check_in ?? false,
      approval_mode: t.approval_mode ?? "manual",
      min_age: age.min_age ?? "",
      max_age: age.max_age ?? "",
      min_rank: rank.min_rank ?? "",
      max_rank: rank.max_rank ?? "",
      format: t.format ?? "single_elimination",
      bo_format: r.bo_format ?? "BO3",
      bo_overrides: (r.bo_overrides as Record<string, string>) ?? {},
      seeding_type: t.seeding_type ?? r.seeding_type ?? "auto",
      server: gs.server ?? "",
      map_pool: Array.isArray(gs.map_pool) ? gs.map_pool.join(", ") : "",
      ban_pick_format: gs.ban_pick_format ?? "team_veto",
      overtime_rule: gs.overtime_rule ?? "sudden_death",
      prize_pool: (t.prize_pool as number | null) ?? "",
      prize_currency: t.prize_currency ?? "JPY",
      prizes: Array.isArray(r.prizes) ? r.prizes : [],
      prize_items: Array.isArray(r.prize_items) ? r.prize_items : [],
      is_streamed: stream.is_streamed ?? false,
      twitch_url: orEmpty(stream.twitch_url),
      youtube_url: orEmpty(stream.youtube_url),
      discord_invite_url: orEmpty(discord.invite_url),
      sponsors: Array.isArray(r.sponsors) ? r.sponsors : [],
      contact_email: orEmpty(contact.email),
      contact_discord: orEmpty(contact.discord),
      contact_twitter: orEmpty(contact.twitter),
      visibility: t.visibility ?? r.visibility ?? "public",
      is_public: t.is_public ?? true,
      analytics_enabled: t.analytics_enabled ?? analytics.enabled ?? true,
      player_stats_enabled: t.player_stats_enabled ?? analytics.player_stats ?? true,
      ranking_enabled: t.ranking_enabled ?? analytics.ranking ?? true,
      bracket_theme: {
        background_url: "", logo_url: "", title: "", ...DEFAULT_COLORS,
        ...(r.bracket_theme ?? {}),
      },
    });
  }, [t, reset, perms.loaded]);

  // ブラケットのタブの「デザインを変更」から来たときは、読み込みの後にデザインの欄まで送る
  useEffect(() => {
    if (t && perms.loaded && window.location.hash === "#bracket-design") {
      document.getElementById("bracket-design")?.scrollIntoView({ block: "start" });
    }
  }, [t, perms.loaded]);

  const onSubmit = handleSubmit((v) => {
    if (!full) {
      update.mutate({ rules: { bracket_theme: themeForSave(v.bracket_theme) } });
      return;
    }
    const num = (x: number | string) => (x !== "" && x != null ? Number(x) : undefined);
    update.mutate({
      name: v.name || undefined,
      subtitle: v.subtitle,
      description: v.description,
      thumbnail_url: v.thumbnail_url,
      banner_url: v.banner_url,
      attachments: v.attachments,
      season: v.season,
      split: v.split,
      tier: v.tier,
      registration_start_at: toIso(v.registration_start_at),
      registration_end_at: toIso(v.registration_end_at),
      check_in_start_at: toIso(v.check_in_start_at),
      check_in_end_at: toIso(v.check_in_end_at),
      start_at: toIso(v.start_at),
      end_at: toIso(v.end_at),
      max_teams: num(v.max_teams),
      min_teams: num(v.min_teams),
      require_team_membership: v.require_team_membership,
      require_check_in: v.require_check_in,
      approval_mode: v.approval_mode,
      format: v.format,
      seeding_type: v.seeding_type,
      prize_pool: num(v.prize_pool),
      prize_currency: v.prize_currency,
      visibility: v.visibility,
      is_public: v.is_public,
      analytics_enabled: v.analytics_enabled,
      player_stats_enabled: v.player_stats_enabled,
      ranking_enabled: v.ranking_enabled,
      age_restriction: {
        ...(num(v.min_age) != null ? { min_age: num(v.min_age) } : {}),
        ...(num(v.max_age) != null ? { max_age: num(v.max_age) } : {}),
      },
      // rank_type など他の項目は残し、「制限なし」の端は消す（ランクのポイントの表はこの範囲を使う）
      rank_restriction: {
        ...((t?.rank_restriction ?? {}) as Record<string, unknown>),
        min_rank: v.min_rank || undefined,
        max_rank: v.max_rank || undefined,
      },
      // 作成時と同じ構造で rules を差し替える
      rules: {
        ...((t?.rules ?? {}) as Record<string, unknown>),
        bo_format: v.bo_format,
        bo_overrides: Object.fromEntries(
          Object.entries(v.bo_overrides ?? {}).filter(([, x]) => x),
        ),
        seeding_type: v.seeding_type,
        tier: v.tier,
        subtitle: v.subtitle,
        thumbnail_url: v.thumbnail_url,
        banner_url: v.banner_url,
        season: v.season,
        split: v.split,
        game_settings: {
          server: v.server,
          map_pool: v.map_pool ? v.map_pool.split(",").map((s) => s.trim()).filter(Boolean) : [],
          ban_pick_format: v.ban_pick_format,
          overtime_rule: v.overtime_rule,
        },
        prizes: v.prizes.map((p) => ({ ...p, amount: Number(p.amount) || 0 })),
        // 内容の無い景品と名前の無いスポンサーは送らない（どちらも任意）
        prize_items: v.prize_items
          .map((p) => ({ target: p.target.trim(), content: p.content.trim() }))
          .filter((p) => p.content),
        sponsors: v.sponsors.filter((s) => s.name.trim()),
        stream: {
          is_streamed: v.is_streamed,
          twitch_url: v.twitch_url,
          youtube_url: v.youtube_url,
        },
        discord: {
          invite_url: v.discord_invite_url,
        },
        contact: {
          email: v.contact_email,
          discord: v.contact_discord,
          twitter: v.contact_twitter,
        },
        visibility: v.visibility,
        analytics: {
          enabled: v.analytics_enabled,
          player_stats: v.player_stats_enabled,
          ranking: v.ranking_enabled,
        },
        bracket_theme: themeForSave(v.bracket_theme),
      },
    });
  });

  if (isLoading || (t && !perms.loaded)) return (
    <div className="flex h-64 items-center justify-center">
      <Loader2 aria-label="読み込み中" className="h-8 w-8 animate-spin text-[var(--v2)]" />
    </div>
  );
  if (!t) return <div className="ns-pad py-16"><div className="ns-empty">大会が見つかりません</div></div>;
  if (perms.loaded && !full && !perms.can("bracket")) {
    return <div className="ns-pad py-16"><div className="ns-empty">この大会を編集する権限がありません</div></div>;
  }

  const gameMaps = (SUPPORTED_GAMES as Record<string, { maps?: readonly string[]; servers?: readonly string[] }>)[t.game];
  const gameRanks = [...((SUPPORTED_GAMES as Record<string, { ranks?: readonly string[] }>)[t.game]?.ranks ?? [])];
  const pageTitle = full ? "大会情報を編集" : "トーナメント表のデザインを編集";

  return (
    <>
      <PageHero
        img={t.banner_url || PHOTO.venue}
        height={280}
        crumb={
          <nav aria-label="パンくずリスト" className="ns-crumb">
            <Link href={`/organizer/tournaments/${id}`} className="min-w-0 shrink truncate">{t.name}</Link>
            <ChevronRight aria-hidden />
            <span aria-current="page">{pageTitle}</span>
          </nav>
        }
        eyebrow={<><Pencil aria-hidden className="h-3.5 w-3.5" />EDIT TOURNAMENT</>}
        title={pageTitle}
        sub={t.name}
      />

      <div className={cn("ns-pad", o.wide)}>
      <form onSubmit={onSubmit} className={cn(o.wzm, "max-w-[900px]")}>
        {update.isError && (
          <p role="alert" className="ns-msg" data-tone="err">
            <AlertCircle aria-hidden />
            <span>{update.error instanceof Error ? update.error.message : "更新に失敗しました"}</span>
          </p>
        )}

        {full && (<>
        {/* 基本情報 */}
        <Section title="基本情報">
          <Field label="大会名">
            <input {...register("name")} className="ns-inp" placeholder="大会名" />
          </Field>
          <Field label="サブタイトル">
            <input {...register("subtitle")} className="ns-inp" placeholder="例: Spring Season" />
          </Field>
          <Field label="大会説明">
            <textarea {...register("description")} rows={4} className="ns-tarea" placeholder="大会の説明..." />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="シーズン">
              <input {...register("season")} className="ns-inp" placeholder="例: 2026" />
            </Field>
            <Field label="スプリット">
              <input {...register("split")} className="ns-inp" placeholder="例: Spring" />
            </Field>
          </div>
          <Field label="大会ティア">
            <NightSelect {...register("tier")}>
              {TIER_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </NightSelect>
          </Field>
          <Field label="ゲームタイトル">
            <input value={t.game} disabled className="ns-inp" />
            <p className="ns-hint">ゲームタイトルは作成後に変更できません</p>
          </Field>
        </Section>

        {/* ビジュアル */}
        <Section title="ビジュアル">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Controller name="thumbnail_url" control={control} render={({ field }) => (
              <ImageUpload value={field.value ?? ""} onChange={field.onChange}
                purpose="team_logo" label="サムネイル" aspectRatio="square" />
            )} />
            <Controller name="banner_url" control={control} render={({ field }) => (
              <ImageUpload value={field.value ?? ""} onChange={field.onChange}
                purpose="team_banner" label="バナー画像" aspectRatio="banner" className="flex-1" />
            )} />
          </div>
          <Field label="添付ファイル">
            <Controller name="attachments" control={control} render={({ field }) => (
              <AttachmentUpload value={field.value ?? []} onChange={field.onChange} />
            )} />
          </Field>
        </Section>

        </>)}

        {/* トーナメント表のデザイン */}
        {perms.can("bracket") && (
        <Section id="bracket-design" title="トーナメント表のデザイン">
          <p className={a.lead2}>
            サイトのトーナメント表と PNG 出力に使います。空欄・既定の色のままなら今までの見た目です。
          </p>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Controller name="bracket_theme.logo_url" control={control} render={({ field }) => (
              <ImageUpload value={field.value ?? ""} onChange={field.onChange}
                purpose="team_logo" label="ロゴ" aspectRatio="square" />
            )} />
            <Controller name="bracket_theme.background_url" control={control} render={({ field }) => (
              <ImageUpload value={field.value ?? ""} onChange={field.onChange}
                purpose="team_banner" label="背景画像" aspectRatio="banner" className="flex-1" />
            )} />
          </div>
          <Field label="見出し（ロゴの横に出します）">
            <input {...register("bracket_theme.title")} maxLength={80} className="ns-inp"
              placeholder="例: 〇〇杯 決勝トーナメント" />
          </Field>
          <div className={o.clr}>
            {([
              ["card_color", "カード"],
              ["text_color", "文字"],
              ["accent_color", "勝者の強調"],
              ["line_color", "線"],
            ] as const).map(([name, label]) => (
              <label key={name}>
                <input type="color" {...register(`bracket_theme.${name}`)} />
                {label}
              </label>
            ))}
          </div>
          <div>
            <button type="button"
              onClick={() => (Object.keys(DEFAULT_COLORS) as (keyof typeof DEFAULT_COLORS)[]).forEach(
                (k) => setValue(`bracket_theme.${k}`, DEFAULT_COLORS[k], { shouldDirty: true }))}
              className="ns-btn-line" data-small>
              <RotateCcw aria-hidden />色を既定に戻す
            </button>
          </div>
        </Section>
        )}

        {full && (<>
        {/* スケジュール */}
        <Section title="スケジュール">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[
              { name: "registration_start_at" as const, label: "参加受付開始" },
              { name: "registration_end_at" as const, label: "参加受付終了" },
              { name: "check_in_start_at" as const, label: "チェックイン開始" },
              { name: "check_in_end_at" as const, label: "チェックイン終了" },
              { name: "start_at" as const, label: "大会開始" },
              { name: "end_at" as const, label: "大会終了" },
            ].map(({ name, label }) => (
              <Field key={name} label={label}>
                <input type="datetime-local" {...register(name)} className="ns-inp" />
              </Field>
            ))}
          </div>
        </Section>

        {/* 参加条件 */}
        <Section title="参加条件">
          <div className="grid grid-cols-2 gap-4">
            <Field label="最大チーム数">
              <input type="number" min={2} max={64} {...register("max_teams")} className="ns-inp" />
            </Field>
            <Field label="最小チーム数">
              <input type="number" min={2} {...register("min_teams")} className="ns-inp" />
            </Field>
            <Field label="最低年齢">
              <input type="number" min={0} {...register("min_age")} className="ns-inp" placeholder="制限なし" />
            </Field>
            <Field label="最高年齢">
              <input type="number" min={0} {...register("max_age")} className="ns-inp" placeholder="制限なし" />
            </Field>
            {(["min_rank", "max_rank"] as const).map((name) => (
              <Field key={name} label={name === "min_rank" ? "最低ランク" : "最高ランク"}>
                <NightSelect {...register(name)}>
                  <option value="">制限なし</option>
                  {gameRanks.map((r) => <option key={r} value={r}>{r}</option>)}
                </NightSelect>
              </Field>
            ))}
          </div>
          <div className="space-y-3">
            <Check {...register("require_team_membership")} label="チーム所属を必須にする" />
            <Check {...register("require_check_in")} label="チェックインを必須にする" />
          </div>
          <Field label="参加承認の方式">
            <NightSelect {...register("approval_mode")}>
              <option value="manual">手動承認（主催者が申請ごとに承認・却下）</option>
              <option value="auto">自動承認（先着順・定員超過分は補欠）</option>
              <option value="lottery">自動承認（抽選・受付終了時に決定）</option>
            </NightSelect>
            <p className="ns-hint">
              抽選は受付終了のタイミングで行います。受付中の申請はすべて「審査中」のままです。
            </p>
          </Field>
        </Section>

        {/* 大会形式 */}
        <Section title="大会形式">
          <Field label="トーナメント形式">
            <NightSelect {...register("format")}>
              {FORMAT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              {/* 以前の画面で作った形式は、保存で黙って別形式に変わらないよう選択肢に残す */}
              {t?.format && !FORMAT_OPTIONS.some((o) => o.value === t.format) && (
                <option value={t.format}>{t.format}（自動生成は未対応）</option>
              )}
            </NightSelect>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="試合形式（既定）">
              <NightSelect {...register("bo_format")}>
                {BO_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
              </NightSelect>
            </Field>
            <Field label="シード方式">
              <NightSelect {...register("seeding_type")}>
                <option value="auto">自動</option>
                <option value="manual">手動</option>
              </NightSelect>
            </Field>
          </div>

          {/* 終盤ラウンドだけ BO を変える。決勝のみ長くする運用が多いため用意している */}
          <Field label="終盤ラウンドの試合形式（任意）">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { key: "final", label: "決勝" },
                { key: "semifinal", label: "準決勝" },
                { key: "quarterfinal", label: "準々決勝" },
              ].map((r) => (
                <div key={r.key}>
                  <span className="mb-1.5 block text-xs font-bold text-[var(--dim)]">{r.label}</span>
                  <NightSelect {...register(`bo_overrides.${r.key}` as never)} aria-label={`${r.label}の試合形式`}>
                    <option value="">既定のまま</option>
                    {BO_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                  </NightSelect>
                </div>
              ))}
            </div>
            <p className="ns-hint">
              「準決勝からBO3」にする場合は、決勝と準決勝の両方をBO3にしてください。
              ブラケット生成後に変更しても、既に作られた試合には反映されません。
            </p>
          </Field>
        </Section>

        {/* 競技設定 */}
        <Section title="競技設定">
          <div className="grid grid-cols-2 gap-4">
            <Field label="サーバー">
              <NightSelect {...register("server")}>
                <option value="">未設定</option>
                {(gameMaps?.servers ?? []).map((s) => <option key={s} value={s}>{s}</option>)}
              </NightSelect>
            </Field>
            <Field label="Ban/Pick形式">
              <NightSelect {...register("ban_pick_format")}>
                <option value="none">なし</option>
                <option value="team_veto">チームVeto（交互）</option>
                <option value="organizer_pick">主催者指定</option>
                <option value="blind_pick">ブラインドピック</option>
              </NightSelect>
            </Field>
          </div>
          <Field label="マッププール（カンマ区切り）">
            <input {...register("map_pool")} className="ns-inp"
              placeholder={(gameMaps?.maps ?? []).slice(0, 4).join(", ")} />
          </Field>
          <Field label="オーバータイム">
            <NightSelect {...register("overtime_rule")}>
              <option value="sudden_death">サドンデス</option>
              <option value="best_of_3">ベスト・オブ・3</option>
              <option value="unlimited">無制限</option>
            </NightSelect>
          </Field>
        </Section>

        {/* 賞金 */}
        <Section title="賞金">
          <div className="grid grid-cols-2 gap-4">
            <Field label="賞金総額">
              <input type="number" min={0} {...register("prize_pool")}
                className={cn("ns-inp", o.amt)} placeholder="0" />
            </Field>
            <Field label="通貨">
              <NightSelect {...register("prize_currency")}>
                <option value="JPY">JPY</option>
                <option value="USD">USD</option>
              </NightSelect>
            </Field>
          </div>
          <div className="space-y-2">
            {prizeFields.fields.map((f, i) => (
              <div key={f.id} className="flex items-center gap-2">
                <input type="number" min={1} {...register(`prizes.${i}.rank_position`)}
                  className="ns-inp !w-20 flex-none" placeholder="順位" aria-label="順位" />
                <input type="number" min={0} {...register(`prizes.${i}.amount`)}
                  className={cn("ns-inp min-w-0 flex-1", o.amt)} placeholder="金額" aria-label="金額" />
                <NightSelect {...register(`prizes.${i}.currency`)} wrapClassName="w-28 flex-none" aria-label="通貨">
                  <option value="JPY">JPY</option>
                  <option value="USD">USD</option>
                </NightSelect>
                <button type="button" onClick={() => prizeFields.remove(i)} className={o.ibt} data-del aria-label="削除">
                  <Trash2 aria-hidden />
                </button>
              </div>
            ))}
            <button type="button"
              onClick={() => prizeFields.append({ rank_position: prizeFields.fields.length + 1, amount: 0, currency: watch("prize_currency") || "JPY" })}
              className="ns-btn-line" data-small>
              <Plus aria-hidden /> 賞金の順位を追加
            </button>
          </div>
          <Field label="景品・副賞（任意）">
            <div className="space-y-2">
              {itemFields.fields.map((f, i) => (
                <div key={f.id} className={o.irow}>
                  <input {...register(`prize_items.${i}.target`)} maxLength={50} aria-label="対象"
                    className="ns-inp" placeholder="例: 優勝 / MVP" />
                  <input {...register(`prize_items.${i}.content`)} maxLength={200} aria-label="内容"
                    className="ns-inp" placeholder="例: ゲーミングマウス（人数分）" />
                  <button type="button" onClick={() => itemFields.remove(i)} aria-label="削除" className={cn(o.ibt, "mt-1.5")} data-del>
                    <Trash2 aria-hidden />
                  </button>
                </div>
              ))}
              <button type="button" onClick={() => itemFields.append({ target: "", content: "" })}
                className="ns-btn-line" data-small>
                <Gift aria-hidden /> 景品を追加
              </button>
            </div>
          </Field>
        </Section>

        {/* 配信 */}
        <Section title="配信情報">
          <Check {...register("is_streamed")} label="配信あり" />
          <div className="grid grid-cols-2 gap-4">
            <Field label="Twitch URL">
              <input {...register("twitch_url")} className="ns-inp" placeholder="https://twitch.tv/..." />
            </Field>
            <Field label="YouTube URL">
              <input {...register("youtube_url")} className="ns-inp" placeholder="https://youtube.com/..." />
            </Field>
          </div>
        </Section>

        {/* Discord */}
        <Section title="Discord">
          <Field label="招待URL">
            <input {...register("discord_invite_url")} className="ns-inp" placeholder="https://discord.gg/..." />
          </Field>
        </Section>

        {/* スポンサー */}
        <Section title="スポンサー">
          <div className="space-y-2">
            {sponsorFields.fields.map((f, i) => (
              <div key={f.id} className="flex items-center gap-2">
                <input {...register(`sponsors.${i}.name`)} className="ns-inp min-w-0 flex-1" placeholder="スポンサー名" aria-label="スポンサー名" />
                <input {...register(`sponsors.${i}.website_url`)} className="ns-inp min-w-0 flex-1" placeholder="URL" aria-label="WebサイトURL" />
                <button type="button" onClick={() => sponsorFields.remove(i)} className={o.ibt} data-del aria-label="削除">
                  <Trash2 aria-hidden />
                </button>
              </div>
            ))}
            <button type="button"
              onClick={() => sponsorFields.append({ name: "", website_url: "", display_order: sponsorFields.fields.length })}
              className="ns-btn-line" data-small>
              <Plus aria-hidden /> スポンサーを追加
            </button>
          </div>
        </Section>

        {/* 問い合わせ */}
        <Section title="問い合わせ先">
          <Field label="メールアドレス">
            <input {...register("contact_email")} className="ns-inp" placeholder="contact@example.com" />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Discord">
              <input {...register("contact_discord")} className="ns-inp" placeholder="username" />
            </Field>
            <Field label="Twitter">
              <input {...register("contact_twitter")} className="ns-inp" placeholder="@なし" />
            </Field>
          </div>
        </Section>

        {/* 公開・分析設定 */}
        <Section title="公開・分析設定">
          <Field label="公開範囲">
            <NightSelect {...register("visibility")}>
              {VISIBILITY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </NightSelect>
          </Field>
          <div className="space-y-3">
            <Check {...register("is_public")} label="一般公開する（大会一覧に表示）" />
            <Check {...register("analytics_enabled")} label="統計分析を有効にする" />
            <Check {...register("player_stats_enabled")} label="プレイヤースタッツを記録する" />
            <Check {...register("ranking_enabled")} label="ランキングに反映する" />
          </div>
        </Section>
        </>)}

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button type="submit" disabled={isSubmitting || update.isPending} className="ns-btn ns-btn-sm">
            <Save aria-hidden />
            {isSubmitting || update.isPending ? "保存中..." : "変更を保存"}
          </button>
          <Link href={`/organizer/tournaments/${id}`} className="ns-btn-line">
            キャンセル
          </Link>
        </div>
      </form>
      </div>
    </>
  );
}

// ── UI ヘルパー ───────────────────────────────────────────────────────────────
function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className={cn(a.card2, "scroll-mt-24")}>
      <h2>{title}</h2>
      <div className={o.sec}>{children}</div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className={o.lb}>{label}</label>
      {children}
    </div>
  );
}

/**
 * react-hook-form の register(...) をそのまま展開できるチェックボックス。
 * register は ref を含むため forwardRef で受け取る必要がある。
 */
const Check = forwardRef<HTMLInputElement, { label: string } & React.InputHTMLAttributes<HTMLInputElement>>(
  function Check({ label, ...props }, ref) {
    return (
      <label className="ns-chk">
        <input type="checkbox" ref={ref} {...props} />
        <span>{label}</span>
      </label>
    );
  },
);
