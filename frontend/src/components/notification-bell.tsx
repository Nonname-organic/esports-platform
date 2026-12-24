"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { useUnreadCount } from "@/features/notifications/hooks/use-notifications";
import { useAuthStore } from "@/store/auth-store";
import s from "./chrome.module.css";

export function NotificationBell() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { data: unreadCount } = useUnreadCount({ enabled: isAuthenticated });

  if (!isAuthenticated) return null;

  return (
    <Link
      href="/notifications"
      className={s.iconBtn}
      aria-label="通知"
    >
      <Bell />
      {unreadCount != null && unreadCount > 0 && (
        <span className={s.cnt}>
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Link>
  );
}
