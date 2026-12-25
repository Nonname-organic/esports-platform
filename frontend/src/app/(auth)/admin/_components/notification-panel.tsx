"use client";

import type { CSSProperties } from "react";
import { formatDistanceToNow } from "date-fns";
import { ja } from "date-fns/locale";
import { Bell, CheckCheck, AlertTriangle, Info, CheckCircle, XCircle } from "lucide-react";
import {
  useAdminNotifications,
  useMarkNotificationRead,
  useMarkAllRead,
} from "@/features/admin/hooks/use-admin";
import a from "@/components/night/acct.module.css";
import s from "@/components/night/admin.module.css";
import type { AdminNotification, NotificationType } from "@/types/admin";

const TYPE_CONFIG: Record<NotificationType, { icon: React.ElementType; c: string }> = {
  warning: { icon: AlertTriangle, c: "#FACC15" },
  error: { icon: XCircle, c: "#FB7185" },
  success: { icon: CheckCircle, c: "#34D399" },
  info: { icon: Info, c: "#A78BFA" },
};

function NotificationItem({ notification }: { notification: AdminNotification }) {
  const cfg = TYPE_CONFIG[notification.type];
  const markRead = useMarkNotificationRead();

  const timeAgo = (() => {
    try {
      return formatDistanceToNow(new Date(notification.created_at), {
        addSuffix: true,
        locale: ja,
      });
    } catch {
      return "—";
    }
  })();

  return (
    <li data-read={notification.is_read || undefined} style={{ "--c": cfg.c } as CSSProperties}>
      <span className={s.fi}><cfg.icon aria-hidden /></span>
      <div className={s.fx}>
        <b>{notification.title}</b>
        <p>{notification.message}</p>
        <div className={s.fm}>
          <span>{timeAgo}</span>
          {notification.action_url && <a href={notification.action_url}>詳細を見る →</a>}
        </div>
      </div>
      {!notification.is_read && (
        <button
          type="button"
          onClick={() => markRead.mutate(notification.id)}
          disabled={markRead.isPending}
          className={s.rd}
          title="既読にする"
          aria-label="既読にする"
        >
          <CheckCheck aria-hidden />
        </button>
      )}
    </li>
  );
}

export function NotificationPanel() {
  const { data: notifications, isLoading } = useAdminNotifications();
  const markAll = useMarkAllRead();

  const unreadCount = notifications?.filter((n) => !n.is_read).length ?? 0;
  const sorted = [...(notifications ?? [])].sort(
    (x, y) => new Date(y.created_at).getTime() - new Date(x.created_at).getTime(),
  );

  return (
    <section className={a.card2}>
      <div className={s.chd}>
        <div>
          <h2>
            <Bell aria-hidden />通知
            {unreadCount > 0 && <span className={s.cnt}>{unreadCount > 9 ? "9+" : unreadCount}</span>}
          </h2>
          <p>{unreadCount > 0 ? `未読 ${unreadCount}件` : "すべて既読"}</p>
        </div>
        {unreadCount > 0 && (
          <button type="button" onClick={() => markAll.mutate()} disabled={markAll.isPending} className="ns-btn-line" data-small>
            <CheckCheck aria-hidden />すべて既読
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="mt-3 space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-[14px] bg-white/5" />
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <div className={a.emp}><Bell aria-hidden />通知はありません</div>
      ) : (
        <ul className={s.nt}>
          {sorted.map((n) => <NotificationItem key={n.id} notification={n} />)}
        </ul>
      )}
    </section>
  );
}
