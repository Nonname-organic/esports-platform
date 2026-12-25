"use client";

import { AlertCircle, Bell, Loader2, Check } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import a from "@/components/night/acct.module.css";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useNotificationPrefs, useUpdateNotificationPrefs } from "@/features/notifications/hooks/use-notifications";
import { cn } from "@/lib/utils";

const CHANNELS: { key: string; label: string; desc: string }[] = [
  { key: "browser", label: "ブラウザ通知", desc: "アプリ内通知とリアルタイム表示" },
  { key: "email", label: "メール通知", desc: "（準備中）" },
];

const CATEGORIES: { key: string; label: string; desc: string }[] = [
  { key: "tournament", label: "大会", desc: "参加承認・却下・大会の進行" },
  { key: "team", label: "チーム", desc: "メンバー追加・変更など" },
  { key: "scout", label: "スカウト", desc: "募集・応募関連" },
  { key: "match", label: "試合", desc: "試合結果・スケジュール" },
];

function Toggle({ on, onClick, disabled, label }: { on: boolean; onClick: () => void; disabled?: boolean; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onClick} disabled={disabled} className="ns-sw" />
  );
}

export default function NotificationSettingsPage() {
  const { ready, authed } = useRequireAuth();
  const { data: prefs, isLoading } = useNotificationPrefs();
  const update = useUpdateNotificationPrefs();

  if (!ready || !authed) return null;

  const toggleChannel = (key: string, cur: boolean) =>
    update.mutate({ channels: { [key]: !cur } });
  const toggleCategory = (key: string, cur: boolean) =>
    update.mutate({ categories: { [key]: !cur } });

  const rows = (items: typeof CHANNELS, group: Record<string, boolean> | undefined, toggle: (key: string, cur: boolean) => void) =>
    items.map((c) => {
      const on = group?.[c.key] ?? true;
      return (
        <div key={c.key} className={a.trow}>
          <span><b>{c.label}</b><small>{c.desc}</small></span>
          <Toggle on={on} label={c.label} onClick={() => toggle(c.key, on)} disabled={update.isPending} />
        </div>
      );
    });

  return (
    <>
      <PageHero
        className={a.ac}
        height={270}
        img={PHOTO.stage}
        imgPos="center 45%"
        crumb={<BackLink fallback="/settings" />}
        eyebrow={<><Bell aria-hidden className="h-3.5 w-3.5" />NOTIFICATIONS</>}
        title="通知設定"
        sub="受け取る通知をチャネル・種別ごとに設定"
        actions={
          update.isPending ? <Loader2 aria-label="保存中" className="h-5 w-5 animate-spin text-white/70" />
          : update.isSuccess ? <Check aria-label="保存しました" className="h-5 w-5 text-emerald-300" />
          : null
        }
      />

      <div className={cn("ns-pad", a.acc, a.nar)}>
        {isLoading || !prefs ? (
          <div className="space-y-3">
            {Array.from({ length: 2 }).map((_, i) => <div key={i} className="h-40 animate-pulse rounded-[22px] bg-white/5" />)}
          </div>
        ) : (
          <>
            {/* チャネル */}
            <section className={a.card2}>
              <h2>チャネル</h2>
              <div className="mt-1.5">{rows(CHANNELS, prefs.channels, toggleChannel)}</div>
              <p className={a.lead2}>※ チャネルをOFFにすると、その手段では全種別の通知が届きません。</p>
            </section>

            {/* 種別 */}
            <section className={a.card2}>
              <h2>通知の種別</h2>
              <div className="mt-1.5">{rows(CATEGORIES, prefs.categories, toggleCategory)}</div>
            </section>

            {update.isError && (
              <p role="alert" className="ns-msg" data-tone="err">
                <AlertCircle aria-hidden />
                {update.error instanceof Error ? update.error.message : "更新に失敗しました"}
              </p>
            )}
          </>
        )}
      </div>
    </>
  );
}
