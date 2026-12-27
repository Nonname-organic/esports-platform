"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { User2, AlertCircle, Check, Gamepad2, Info, Trash2, ExternalLink, Loader2, Users, UserSearch } from "lucide-react";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import a from "@/components/night/acct.module.css";
import { apiClient } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { SELECTABLE_GAMES, type GameType } from "@/types/tournament";

// 選択可能タイトルは SELECTABLE_GAMES に一元化（現在は VALORANT のみ）
const GAMES: { value: GameType; label: string }[] = SELECTABLE_GAMES;

const schema = z.object({
  game: z.enum(["VALORANT"] as const),
  // Tracker の URL か Riot ID。URL からの Riot ID の読み取りは backend が行う
  riot_id: z.string().trim().min(1, "Tracker の URL か Riot ID を入力してください").max(300),
  discord_id: z.string().max(100).optional(),
});

type FormValues = z.infer<typeof schema>;

const TRACKER_PLACEHOLDER = "https://tracker.gg/valorant/profile/riot/名前%23タグ/overview";

export default function PlayerPage() {
  const { ready, authed } = useRequireAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const { data: myPlayer, isLoading: meLoading } = useQuery({
    queryKey: ["players", "me"],
    queryFn: () => apiClient.get<{ data: any | null }>("/api/v1/players/me"),
    select: (res) => res.data,
  });

  const create = useMutation({
    mutationFn: (values: FormValues) =>
      apiClient.post("/api/v1/players", {
        game: values.game,
        riot_id: values.riot_id,
        discord_id: values.discord_id || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["players", "me"] });
    },
  });

  const unregister = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/api/v1/players/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["players", "me"] });
      setConfirmDelete(false);
    },
  });

  // 登録済みビューのインライン編集（Riot ID / Discord）
  const [editRiotId, setEditRiotId] = useState("");
  const [editDiscord, setEditDiscord] = useState("");
  const [editReading, setEditReading] = useState("");
  useEffect(() => {
    if (myPlayer) {
      setEditRiotId(myPlayer.riot_id ?? "");
      setEditDiscord(myPlayer.discord_id ?? "");
      setEditReading(myPlayer.name_reading ?? "");
    }
  }, [myPlayer?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = useMutation({
    mutationFn: () =>
      apiClient.patch(`/api/v1/players/${myPlayer.id}`, {
        riot_id: editRiotId.trim(),
        discord_id: editDiscord.trim(),
        name_reading: editReading.trim(),  // 空は消す
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["players", "me"] });
    },
  });

  const {
    register, handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { game: "VALORANT" },
  });

  const hero = (title: string, sub: string) => (
    <PageHero
      className={a.ac}
      height={270}
      img={PHOTO.confetti}
      imgPos="center 40%"
      eyebrow={<><User2 aria-hidden className="h-3.5 w-3.5" />PLAYER</>}
      title={title}
      sub={sub}
    />
  );

  if (!ready || !authed) return null;

  if (meLoading) {
    return (
      <div className="flex h-[calc(100vh-var(--hh))] items-center justify-center">
        <Loader2 aria-label="読み込み中" className="h-8 w-8 animate-spin text-[var(--v2)]" />
      </div>
    );
  }

  // 登録済みの場合：プレイヤー情報を表示
  if (myPlayer) {
    return (
      <>
        {hero("プレイヤー", "登録済みのプレイヤー情報")}

        <div className={cn("ns-pad", a.acc, a.nar)}>
          {/* プレイヤーカード */}
          <section className={a.card2}>
            <div className="flex items-center justify-between gap-3">
              <span className="ns-tg" data-en data-tone="v">{myPlayer.game}</span>
              <a href={`/players/${myPlayer.id}`} className={cn(a.lnk2, "inline-flex items-center gap-1.5")}>
                公開プロフィール <ExternalLink aria-hidden className="h-3 w-3" />
              </a>
            </div>

            {/* Riot ID / Discord（インライン編集可能） */}
            <div className="ns-form mt-5">
              <div className="ns-fl">
                <label htmlFor="player-riot">Tracker の URL または Riot ID</label>
                <input
                  id="player-riot"
                  value={editRiotId}
                  onChange={(e) => setEditRiotId(e.target.value)}
                  className="ns-inp"
                  placeholder={TRACKER_PLACEHOLDER}
                  maxLength={300}
                />
                <p className="ns-hint flex flex-wrap items-center gap-x-3">
                  <span>登録中の Riot ID: {myPlayer.riot_id ?? "—"}</span>
                  {myPlayer.tracker_url && (
                    <a href={myPlayer.tracker_url} target="_blank" rel="noopener noreferrer" className={cn(a.lnk2, "inline-flex items-center gap-1")}>
                      Tracker で確認 <ExternalLink aria-hidden className="h-3 w-3" />
                    </a>
                  )}
                </p>
              </div>
              <div className="ns-fl">
                <label htmlFor="player-reading">選手名の読み方</label>
                <input
                  id="player-reading"
                  value={editReading}
                  onChange={(e) => setEditReading(e.target.value)}
                  className="ns-inp"
                  placeholder="例: えーす（実況が読み上げます。公開されます）"
                  maxLength={100}
                />
              </div>
              <div className="ns-fl">
                <label htmlFor="player-discord">Discord</label>
                <input
                  id="player-discord"
                  value={editDiscord}
                  onChange={(e) => setEditDiscord(e.target.value)}
                  className="ns-inp"
                  placeholder="Discordユーザー名（任意）"
                  maxLength={100}
                />
              </div>
              <div className={a.fbt}>
                <button
                  type="button"
                  onClick={() => update.mutate()}
                  disabled={update.isPending || !editRiotId.trim()}
                  className="ns-btn ns-btn-sm"
                >
                  {update.isPending ? <Loader2 aria-hidden className="animate-spin" /> : update.isSuccess ? <Check aria-hidden /> : null}
                  {update.isSuccess && !update.isPending ? "保存しました" : "変更を保存"}
                </button>
              </div>
              {update.isError && (
                <p role="alert" className="ns-msg" data-tone="err">
                  <AlertCircle aria-hidden />
                  {update.error instanceof Error ? update.error.message : "保存に失敗しました"}
                </p>
              )}
              <dl className={cn(a.kv2, a.more)}>
                <div><dt>登録日</dt><dd>{new Date(myPlayer.created_at).toLocaleDateString("ja-JP")}</dd></div>
              </dl>
            </div>
          </section>

          <div className={a.frow2}>
            {/* チームを探す (LFT) — 自分のLFT掲載の作成・編集 */}
            <Link href="/scout/lft/me" className={a.ltile}>
              <span className={a.hi}><UserSearch aria-hidden /></span>
              <span><b>チームを探す (LFT)</b><small>自分のLFT掲載を作成・編集する</small></span>
              <ExternalLink aria-hidden />
            </Link>

            {/* メンバー募集 (LFP) — 自分のチームの募集の作成・編集 */}
            <Link href="/scout/lfp" className={a.ltile}>
              <span className={a.hi}><Users aria-hidden /></span>
              <span><b>メンバー募集 (LFP)</b><small>チームの募集を作成・編集する（自分の募集は詳細ページから編集）</small></span>
              <ExternalLink aria-hidden />
            </Link>
          </div>

          {/* 登録解除 */}
          <section className={a.card2} data-danger>
            <h2><Trash2 aria-hidden /> プレイヤー登録を解除</h2>
            <p className={a.lead2}>解除するとチームメンバーシップも失われます。再登録は可能です。</p>
            {!confirmDelete ? (
              <button type="button" onClick={() => setConfirmDelete(true)} className="ns-btn-danger mt-4">
                登録解除へ
              </button>
            ) : (
              <div className={cn(a.fbt, "mt-4")}>
                <button type="button" onClick={() => unregister.mutate(myPlayer.id)} disabled={unregister.isPending} className="ns-btn-danger">
                  {unregister.isPending && <Loader2 aria-hidden className="animate-spin" />}
                  解除する
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)} className="ns-btn-line">
                  キャンセル
                </button>
              </div>
            )}
            {unregister.isError && (
              <p role="alert" className="ns-msg mt-4" data-tone="err">
                <AlertCircle aria-hidden />
                {unregister.error instanceof Error ? unregister.error.message : "解除に失敗しました"}
              </p>
            )}
          </section>
        </div>
      </>
    );
  }

  // 未登録の場合：登録フォームを表示
  return (
    <>
      {hero("プレイヤー登録", "チームに参加してトーナメントに出場しよう")}

      <form onSubmit={handleSubmit((v) => create.mutate(v))} className={cn("ns-pad", a.acc, a.nar)}>
        {create.isError && (
          <p role="alert" className="ns-msg" data-tone="err">
            <AlertCircle aria-hidden />
            {create.error instanceof Error ? create.error.message : "登録に失敗しました"}
          </p>
        )}

        {/* ゲーム選択 */}
        <section className={a.card2}>
          <h2><Gamepad2 aria-hidden /> プレイするゲーム</h2>
          <div className="ns-choice mt-4" style={{ "--n": 3 } as React.CSSProperties} role="radiogroup" aria-label="プレイするゲーム">
            {GAMES.map((g) => (
              <label key={g.value}>
                <input type="radio" {...register("game")} value={g.value} className="sr-only" />
                <Gamepad2 aria-hidden />
                <b>{g.label}</b>
              </label>
            ))}
          </div>
        </section>

        {/* Riot ID */}
        <section className={a.card2}>
          <h2>ゲーム情報</h2>
          <div className="ns-form mt-5">
            <div className="ns-fl">
              <label htmlFor="player-riot"><span>Tracker の URL<span className="ns-req">*</span></span></label>
              <input
                id="player-riot"
                {...register("riot_id")}
                className="ns-inp"
                aria-invalid={!!errors.riot_id}
                placeholder={TRACKER_PLACEHOLDER}
              />
              {errors.riot_id && <p className="ns-ferr"><AlertCircle aria-hidden />{errors.riot_id.message}</p>}
            </div>
            <p className="ns-msg">
              <Info aria-hidden />
              tracker.gg で自分のプロフィールを開き、アドレスをそのまま貼り付けてください。Riot ID（名前#タグ）はこの URL から読み取ります。Riot ID を直接入力しても登録できます。
            </p>
          </div>
        </section>

        {/* Discord */}
        <section className={a.card2}>
          <h2>Discord（任意）</h2>
          <div className="ns-fl mt-4">
            <input {...register("discord_id")} className="ns-inp" placeholder="username または username#1234" aria-label="Discord" />
            <p className="ns-hint">チームマネージャーからの連絡に使用されます</p>
          </div>
        </section>

        <div className={a.fbt}>
          <button type="submit" disabled={isSubmitting || create.isPending} className="ns-btn">
            {(isSubmitting || create.isPending) && <Loader2 aria-hidden className="animate-spin" />}
            {isSubmitting || create.isPending ? "登録中..." : "プレイヤー登録する"}
          </button>
          <button type="button" onClick={() => router.back()} className="ns-btn-line">
            キャンセル
          </button>
        </div>
      </form>
    </>
  );
}
