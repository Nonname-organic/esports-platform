"use client";

import { useState } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ja } from "date-fns/locale";
import {
  Bell, Check, CheckCheck, Trash2, Search,
  Trophy, Users, Swords, AlertCircle, Calendar, BarChart2, Info,
} from "lucide-react";
import { PageHero } from "@/components/night/page-hero";
import { PHOTO } from "@/components/night/photos";
import a from "@/components/night/acct.module.css";
import s from "./notifications.module.css";
import {
  useNotifications, useMarkRead, useMarkAllRead, useDeleteNotification,
} from "@/features/notifications/hooks/use-notifications";
import { cn } from "@/lib/utils";
import type { NotificationItem } from "@/features/notifications/api/notification-api";

// 通知種別 → アイコン/色
const TYPE_CONFIG: Record<string, { icon: React.ElementType; color: string }> = {
  tournament_invite: { icon: Trophy, color: "#A78BFA" },
  team_invite: { icon: Users, color: "#C084FC" },
  application_approved: { icon: Check, color: "#34D399" },
  registration_approved: { icon: Check, color: "#34D399" },
  application_rejected: { icon: AlertCircle, color: "#F87171" },
  registration_rejected: { icon: AlertCircle, color: "#F87171" },
  match_reminder: { icon: Calendar, color: "#FACC15" },
  match_scheduled: { icon: Calendar, color: "#FACC15" },
  checkin_reminder: { icon: Calendar, color: "#60A5FA" },
  check_in_reminder: { icon: Calendar, color: "#60A5FA" },
  result_updated: { icon: Swords, color: "#22D3EE" },
  match_result: { icon: Swords, color: "#22D3EE" },
  ranking_updated: { icon: BarChart2, color: "#FB923C" },
  general: { icon: Info, color: "#94A3B8" },
};

const FILTERS = [
  { value: "all", label: "すべて" },
  { value: "unread", label: "未読" },
];

export default function NotificationsPage() {
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [search, setSearch] = useState("");

  const { data, isLoading } = useNotifications({
    unread: filter === "unread",
    search: search || undefined,
  });
  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();
  const deleteNotif = useDeleteNotification();

  const notifications = data?.data ?? [];
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <>
      <PageHero
        className={a.ac}
        height={270}
        img={PHOTO.stage}
        imgPos="center 45%"
        eyebrow={<><Bell aria-hidden className="h-3.5 w-3.5" />NOTIFICATIONS</>}
        title="通知センター"
        sub={unreadCount > 0 ? `未読 ${unreadCount}件` : "すべて既読"}
        actions={unreadCount > 0 && (
          <button type="button" onClick={() => markAllRead.mutate()} disabled={markAllRead.isPending} className="ns-btn-line">
            <CheckCheck aria-hidden /> すべて既読
          </button>
        )}
      />

      <div className={cn("ns-pad", a.acc, a.nar)}>
        {/* フィルター + 検索 */}
        <div className={s.nf}>
          <div className={s.q}>
            <Search aria-hidden />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="通知を検索..."
              aria-label="通知を検索"
              className="ns-inp"
            />
          </div>
          <div className="ns-seg" role="group" aria-label="表示する通知">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setFilter(f.value as "all" | "unread")}
                aria-pressed={filter === f.value}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* 通知リスト */}
        {isLoading ? (
          <div className={s.nl}>
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-20 animate-pulse rounded-[18px] bg-white/5" />
            ))}
          </div>
        ) : notifications.length === 0 ? (
          <div className="ns-empty">
            <Bell aria-hidden />
            <b>通知はありません</b>
            <p>{filter === "unread" ? "未読の通知はありません" : "新しい通知が届くとここに表示されます"}</p>
          </div>
        ) : (
          <div className={s.nl}>
            {notifications.map((n) => (
              <NotificationCard
                key={n.id}
                notification={n}
                onRead={() => markRead.mutate(n.id)}
                onDelete={() => deleteNotif.mutate(n.id)}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function NotificationCard({
  notification, onRead, onDelete,
}: {
  notification: NotificationItem;
  onRead: () => void;
  onDelete: () => void;
}) {
  const cfg = TYPE_CONFIG[notification.type] ?? TYPE_CONFIG.general;
  const Icon = cfg.icon;
  // メールのように、まず本文を開いて読ませる。押した瞬間に外部サイト
  // （Discord招待）へ飛ばすと、何の通知だったか分からないまま遷移してしまう。
  const [open, setOpen] = useState(false);

  // 本文から Discord 招待URLを拾って、専用のボタンとして出す
  const discordUrl = (() => {
    const fromMeta = (notification.metadata as Record<string, unknown> | undefined)?.discord_invite;
    if (typeof fromMeta === "string" && fromMeta) return fromMeta;
    const m = notification.body?.match(/https:\/\/discord\.gg\/[A-Za-z0-9-]+/);
    return m ? m[0] : null;
  })();

  const timeAgo = (() => {
    try {
      return formatDistanceToNow(new Date(notification.created_at), { addSuffix: true, locale: ja });
    } catch {
      return "";
    }
  })();

  const toggle = () => {
    setOpen((v) => !v);
    if (!notification.is_read) onRead();
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={toggle}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggle();
        }
      }}
      className={s.nr}
      // 未読は帯と背景で立たせる。既読は沈めて、一覧で区別が付くようにする
      data-unread={!notification.is_read || undefined}
      data-open={open || undefined}
    >
      <span className={s.ni} style={{ "--c": cfg.color } as React.CSSProperties}><Icon aria-hidden /></span>

      <div className={s.nb}>
        <p className={s.nt}>
          <span className={s.rp}>{notification.is_read ? "既読" : "未読"}</span>
          <b>{notification.title}</b>
          <time dateTime={notification.created_at}>{timeAgo}</time>
        </p>
        {notification.body && <p className={s.nd}>{notification.body}</p>}

        {open && (discordUrl || notification.action_url?.startsWith("/")) && (
          <p className={s.na}>
            {discordUrl && (
              <a
                href={discordUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className={s.dc}
              >
                Discordサーバーに参加する
              </a>
            )}
            {notification.action_url?.startsWith("/") && (
              <Link
                href={notification.action_url}
                onClick={(e) => e.stopPropagation()}
                className="ns-btn-line"
                data-small
              >
                ページを開く
              </Link>
            )}
          </p>
        )}
      </div>

      <div className={s.nx}>
        {!notification.is_read && (
          <button
            type="button"
            onClick={(e) => { e.preventDefault(); onRead(); }}
            title="既読にする"
            aria-label="既読にする"
          >
            <Check aria-hidden />
          </button>
        )}
        <button
          type="button"
          onClick={(e) => { e.preventDefault(); onDelete(); }}
          title="削除"
          aria-label="削除"
        >
          <Trash2 aria-hidden />
        </button>
      </div>
    </div>
  );
}
